#!/usr/bin/env node
/**
 * Which reviews a change needs, from the paths it touches: CLAUDE.md → Agents points here, and
 * these rules are the only copy, so it's decided the same way every time. With `--body`, it also
 * checks a PR description's Review section gives every agent a line, and doesn't call a needed one
 * "not needed". The ship-check skill runs both.
 *
 *   node scripts/reviews-needed.mjs                          # against main, staged work included
 *   node scripts/reviews-needed.mjs --base origin/main --body <pr-body.md>
 */
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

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

function git(...args) {
  return execFileSync("git", args, { encoding: "utf8" });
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
  const needed = agentsNeeded(paths, schemaDiff);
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
