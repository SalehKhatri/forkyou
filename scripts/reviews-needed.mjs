#!/usr/bin/env node
/**
 * Which reviews a change needs, from the paths it touches: CLAUDE.md → Agents points here, and
 * these rules are the only copy, so it's decided the same way every time. A file whose diff only
 * changes comments needs the reviewer, never the design critic or perf-bench. With `--body`, it also
 * checks a PR description's Review section gives every agent a line, and doesn't call a needed one
 * "not needed". The ship-check skill runs both.
 *
 *   node scripts/reviews-needed.mjs                          # against main, staged work included
 *   node scripts/reviews-needed.mjs --base origin/main --body <pr-body.md>
 */
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import ts from "typescript";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");

export const AGENTS = ["reviewer", "design-critic", "perf-bench", "ship-check"];

/** The services whose queries carry the busiest endpoints: a change there gets perf-bench. */
const BUSY_SERVICES = [
  "ingest",
  "rollups",
  "stats",
  "leaderboard",
  "rank-badges",
  "presence",
  "profile",
];

/**
 * The agents a change needs, in CLAUDE.md's order. `schemaDiff` is the diff of
 * `apps/api/src/db/schema.ts`, read for index changes.
 */
export function agentsNeeded(paths, schemaDiff = "") {
  const needed = new Set(["ship-check"]);
  if (paths.some((p) => !p.startsWith("docs/") && p !== "README.md")) needed.add("reviewer");
  if (paths.some((p) => p.startsWith("apps/web/src/") && !/\.test\.tsx?$/.test(p)))
    needed.add("design-critic");
  const busy = paths.some((p) => BUSY_SERVICES.some((s) => p === `apps/api/src/services/${s}.ts`));
  const index = schemaDiff
    .split("\n")
    .some((l) => /^[+-](?![+-])/.test(l) && /\b(uniqueIndex|index)\(/.test(l));
  if (busy || index) needed.add("perf-bench");
  return AGENTS.filter((a) => needed.has(a));
}

/**
 * What's wrong with a PR description's Review section for the agents `needed`: every agent has a
 * `- **name:**` line, and a needed one isn't "not needed".
 */
export function reviewProblems(body, needed) {
  const section = body.split(/^## Review\s*$/m)[1]?.split(/^## /m)[0] ?? "";
  if (!section.trim()) return ["The PR description has no ## Review section."];
  const problems = [];
  for (const agent of AGENTS) {
    const line = new RegExp(`^- \\*\\*${agent}:\\*\\*\\s*(.*)$`, "m").exec(section);
    // The template's placeholder is an HTML comment: a line with only that isn't filled in.
    const said = (line?.[1] ?? "").replace(/<!--.*?-->/g, "").trim();
    if (!line) problems.push(`Review section: no line for ${agent}.`);
    else if (!said) problems.push(`Review section: ${agent}'s line isn't filled in.`);
    else if (needed.includes(agent) && /^(not needed|n\/a|skipped|none)\b/i.test(said))
      problems.push(
        `Review section: ${agent} is needed for these paths (CLAUDE.md → Agents), not "not needed".`,
      );
  }
  return problems;
}

/**
 * A `sql`-tagged template's text as Postgres reads it: each line comment (`-- …`) and each run of
 * whitespace outside a string or quoted name becomes one space. To TypeScript they're part of a
 * string, so deleting a comment line would look like a code change, but neither can change a
 * query. Text this can't read safely (`$$` quoting, backslashes, `E'…'`, or a string left open
 * at a `${…}`) is returned as it is, so any change to it counts as code.
 */
function plainSql(sql) {
  if (/\$\w*\$|\\|\bE'/i.test(sql)) return sql;
  let out = "";
  let quote = "";
  const space = () => {
    if (!out.endsWith(" ")) out += " ";
  };
  for (let i = 0; i < sql.length; i++) {
    const c = sql[i] ?? "";
    // A doubled quote inside a string is an escape: closing and reopening leaves it quoted.
    if (quote) {
      out += c;
      if (c === quote) quote = "";
    } else if (c === "'" || c === '"') {
      out += c;
      quote = c;
    } else if (c === "-" && sql[i + 1] === "-") {
      while (i + 1 < sql.length && sql[i + 1] !== "\n") i++;
      space();
    } else if (/\s/.test(c)) space();
    else out += c;
  }
  return quote ? sql : out;
}

/** `text` with every `sql`-tagged template's own text (never a `${…}` expression) made plain. */
function plainSqlTemplates(file, text) {
  const ranges = [];
  const visit = (node) => {
    if (ts.isTaggedTemplateExpression(node) && node.tag.getText(file) === "sql") {
      const t = node.template;
      // The parts between the delimiters: "`…${", "}…${", "}…`".
      const parts = ts.isNoSubstitutionTemplateLiteral(t)
        ? [t]
        : [t.head, ...t.templateSpans.map((s) => s.literal)];
      for (const part of parts) {
        const end = part.getEnd() - (ts.isTemplateHead(part) || ts.isTemplateMiddle(part) ? 2 : 1);
        ranges.push([part.getStart(file) + 1, end]);
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(file);
  let out = text;
  // From the end, so the earlier ranges' offsets still hold.
  for (const [from, to] of ranges.sort((a, b) => b[0] - a[0])) {
    out = out.slice(0, from) + plainSql(out.slice(from, to)) + out.slice(to);
  }
  return out;
}

/** JSX text as React renders it: lines trimmed where they meet, blank ones dropped (Babel's rule). */
function renderedJsxText(text) {
  const lines = text.replace(/\t/g, " ").split(/\r\n|\n|\r/);
  return lines
    .map((line, i) => (i > 0 ? line.replace(/^ +/, "") : line))
    .map((line, i) => (i < lines.length - 1 ? line.replace(/ +$/, "") : line))
    .filter(Boolean)
    .join(" ");
}

/**
 * JSX children as they render: a `{/* … *\/}` comment is an empty expression node, and deleting
 * one would look like a code change. Drops those, and joins the text around them the way React
 * renders it, so whether a deleted comment changed the text's spacing is still caught.
 */
const renderedJsx = (context) => {
  const f = context.factory;
  const children = (nodes) => {
    const out = [];
    let text = null;
    const flush = () => {
      if (text) out.push(f.createJsxText(text));
      text = null;
    };
    for (const child of nodes) {
      if (ts.isJsxExpression(child) && !child.expression && !child.dotDotDotToken) continue;
      if (ts.isJsxText(child)) text = (text ?? "") + renderedJsxText(child.text);
      else {
        flush();
        out.push(child);
      }
    }
    flush();
    return out;
  };
  const visit = (node) => {
    const n = ts.visitEachChild(node, visit, context);
    if (ts.isJsxElement(n))
      return f.updateJsxElement(n, n.openingElement, children(n.children), n.closingElement);
    if (ts.isJsxFragment(n))
      return f.updateJsxFragment(n, n.openingFragment, children(n.children), n.closingFragment);
    return n;
  };
  return (file) => ts.visitNode(file, visit);
};

/** A file parsed by TypeScript and printed back without comments, or null if it can't be read. */
function withoutComments(path, text) {
  const kind = path.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
  const parse = (t) => ts.createSourceFile(path, t, ts.ScriptTarget.Latest, true, kind);
  const first = parse(text);
  // A file that doesn't parse can't be compared: treat it as changed.
  if (first.parseDiagnostics?.length) return null;
  const file = parse(plainSqlTemplates(first, text));
  if (file.parseDiagnostics?.length) return null;
  const [rendered] = ts.transform(file, [renderedJsx]).transformed;
  return ts.createPrinter({ removeComments: true }).printFile(rendered ?? file);
}

/**
 * Whether a change to a TypeScript or JavaScript file is only to its comments (or layout), so it
 * needs no review beyond the reviewer's: a comment can't change what a page looks like or how fast
 * a query runs. Both versions are parsed and printed without comments, and must be identical, so
 * strings, JSX text, private fields and moved lines all count as code. Any other kind of file
 * (CSS, SQL, Markdown) always counts as changed. `before` or `after` is null for an added or
 * deleted file, which is a change. Directive comments (`@ts-expect-error`, `biome-ignore`,
 * `@vitest-environment`) count as comments too: the reviewer still reads them, and lint, typecheck
 * and tests catch a deleted one that mattered.
 */
export function commentOnly(path, before, after) {
  if (!/\.(ts|tsx|js|mjs)$/.test(path) || before === null || after === null) return false;
  if (before === after) return false;
  const old = withoutComments(path, before);
  return old !== null && old === withoutComments(path, after);
}

function git(...args) {
  return execFileSync("git", args, {
    cwd: ROOT,
    encoding: "utf8",
    stdio: ["pipe", "pipe", "pipe"],
  });
}

function main(argv) {
  const value = (flag) => {
    const i = argv.indexOf(flag);
    return i >= 0 ? argv[i + 1] : undefined;
  };
  const base = value("--base") ?? "main";
  // Against the working tree, so staged work that isn't committed yet counts (reviews run before
  // the commit, CLAUDE.md → Agents → Snapshot).
  // --no-renames: a moved file counts at both paths, so moving one out of a watched folder still
  // gets its review.
  const paths = git("diff", "--name-only", "--no-renames", base).split("\n").filter(Boolean);
  const schemaDiff = git("diff", base, "--", "apps/api/src/db/schema.ts");
  // A file whose diff is only comments still needs the reviewer, never the design critic or
  // perf-bench: count it as a change outside their folders.
  const read = (p) => (existsSync(join(ROOT, p)) ? readFileSync(join(ROOT, p), "utf8") : null);
  const atBase = (p) => {
    try {
      return git("show", `${base}:${p}`);
    } catch {
      return null; // added since the base
    }
  };
  const watched = paths.map((p) => (commentOnly(p, atBase(p), read(p)) ? `comment-only:${p}` : p));
  const needed = agentsNeeded(watched, schemaDiff);
  console.log(needed.join("\n"));
  const bodyFile = value("--body");
  if (!bodyFile) return 0;
  const problems = reviewProblems(readFileSync(bodyFile, "utf8"), needed);
  for (const p of problems) console.error(p);
  return problems.length ? 1 : 0;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  process.exit(main(process.argv.slice(2)));
}
