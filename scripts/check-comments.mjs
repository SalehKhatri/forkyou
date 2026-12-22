#!/usr/bin/env node
/**
 * Checks code comments against the comment rule, in `pnpm lint:ci`: a comment stays only for a
 * surprise, a trap or a non-obvious choice. This checks the mechanical part and fails on what
 * can't be right, warns on what usually isn't; a reviewer judges the rest. Exported-function docs
 * are checked on `export function`, `export default function` and `export const f = () => …`,
 * not on `export { f }` lists or wrapped components (`forwardRef`, `memo`).
 *
 *   node scripts/check-comments.mjs
 */
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import ts from "typescript";
import { citedNumbers } from "./adr.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");

const GUIDE = /\b(AGENTS|CLAUDE)\.md\b/;
// A purpose ("is used for signing") isn't history, so the phrase needs a subject in front of it,
// and "previously" has to open a sentence or a clause.
const HISTORY = [
  /\b(?:it|this|that|we|they|which|these|those|he|she)\s+used to\b/i,
  /\bused to be\b/i,
  /(?:^|[.!?;:]\s+)previously\b/i,
  /\bpreviously,/i,
  /\bwas changed\b/i,
  /\bchanged in #\d/i,
];
const STATUS = /\b[45]\d\d\b/g;
const STOP = new Set(
  "a an and are as at be by for from if in into is it its of on or so that the their them then this to was when which with".split(
    " ",
  ),
);

const isJsxParent = (node) => node && (ts.isJsxElement(node) || ts.isJsxFragment(node));

/** Every comment in `file`, with its text and 1-based line; JSX `{/* … *\/}` ones included. */
function commentsIn(file) {
  const text = file.getFullText();
  const seen = new Map();
  const add = (ranges) => {
    for (const r of ranges ?? []) seen.set(r.pos, r.end);
  };
  const visit = (node) => {
    // Around a JSX child, and after an opening tag, is JSX text, not trivia: `<p>{x} // b</p>`.
    const jsxChild = isJsxParent(node.parent) && !ts.isJsxOpeningLikeElement(node);
    const opening = ts.isJsxOpeningElement(node) || ts.isJsxOpeningFragment(node);
    if (!jsxChild && !ts.isJsxText(node)) add(ts.getLeadingCommentRanges(text, node.pos));
    if (!jsxChild && !opening && !ts.isJsxText(node)) {
      add(ts.getTrailingCommentRanges(text, node.end));
    }
    // An empty `{/* … */}` has no child to hang the comment on. It sits after the `{` mid-line,
    // where TypeScript reports a comment as trailing, not leading.
    if (ts.isJsxExpression(node) && !node.expression) {
      add(ts.getTrailingCommentRanges(text, node.getStart(file) + 1));
    }
    ts.forEachChild(node, visit);
  };
  visit(file);
  add(ts.getLeadingCommentRanges(text, file.endOfFileToken.pos));
  return [...seen]
    .sort((a, b) => a[0] - b[0])
    .map(([pos, end]) => ({
      text: text.slice(pos, end),
      line: file.getLineAndCharacterOfPosition(pos).line + 1,
    }));
}

/** A comment's text lines, without its delimiters, the leading `*` or `//`, or blank lines. */
const textLines = (comment) =>
  comment
    .replace(/^\/\*\*?|\*\/$/g, "")
    .split("\n")
    .map((l) => l.replace(/^\s*(?:\/\/|\*)?\s?/, "").trim())
    .filter(Boolean);

const words = (s) =>
  s
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .toLowerCase()
    .match(/[a-z]+/g) ?? [];
const stem = (w) => w.replace(/(ies|es|s)$/, "");

/** Exported functions with their name; an overloaded name once, at its first declaration. */
function exportedFunctions(file) {
  const found = new Map();
  const has = (node, kind) => ts.getModifiers(node)?.some((m) => m.kind === kind) ?? false;
  const isFunction = (e) => e && (ts.isArrowFunction(e) || ts.isFunctionExpression(e));
  for (const node of file.statements) {
    if (ts.isFunctionDeclaration(node) && has(node, ts.SyntaxKind.ExportKeyword)) {
      const name = node.name?.text ?? "the default export";
      if (!found.has(name)) found.set(name, node);
    } else if (ts.isVariableStatement(node) && has(node, ts.SyntaxKind.ExportKeyword)) {
      for (const d of node.declarationList.declarations) {
        if (ts.isIdentifier(d.name) && isFunction(d.initializer)) found.set(d.name.text, node);
      }
    } else if (ts.isExportAssignment(node) && isFunction(node.expression)) {
      found.set("the default export", node);
    }
  }
  return [...found].map(([name, node]) => ({ name, node }));
}

/**
 * The comment-rule problems in one file's text: `errors` fail the check, `warnings` don't. Each is
 * `line: message`, and the message says what to do and why.
 */
export function commentProblems(path, source) {
  const kind = path.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
  const file = ts.createSourceFile(path, source, ts.ScriptTarget.Latest, true, kind);
  const comments = commentsIn(file);
  const errors = [];
  const warnings = [];

  // All comments as one text, so a citation split across `//` lines still counts.
  const starts = [];
  let joined = "";
  for (const c of comments) {
    starts.push(joined.length);
    joined += `${c.text}\n`;
  }
  const lineAt = (at) => comments[starts.findLastIndex((s) => s <= at)]?.line ?? 1;
  const adrs = citedNumbers(joined).map(({ at }) => lineAt(at));
  if (adrs.length > 1) {
    errors.push(
      `${adrs[1]}: ${adrs.length} ADR citations (lines ${adrs.join(", ")}). Cite one, in the file's header: the ADR explains the area once, and more copies go stale.`,
    );
  }
  for (const c of comments) {
    const flat = textLines(c.text).join(" ");
    if (GUIDE.test(flat)) {
      errors.push(
        `${c.line}: a comment points to AGENTS.md or CLAUDE.md. State the reason itself, or nothing: those files change, and the pointer then leads nowhere.`,
      );
    }
    const history = HISTORY.map((re) => re.exec(flat)?.[0]).find(Boolean);
    if (history) {
      errors.push(
        `${c.line}: "${history.trim()}" describes history. Say what the code does now; git and the PR keep the history.`,
      );
    }
  }

  for (const { name, node } of exportedFunctions(file)) {
    // TypeScript's own attachment: the doc comments in the function's leading trivia, last nearest.
    const docs = node.jsDoc ?? [];
    const doc = docs.at(-1);
    if (!doc) continue;
    // A lone doc above the file's first statement, a blank line away, is the file's header.
    const gap = source.slice(doc.end, node.getStart(file));
    if (docs.length === 1 && node === file.statements[0] && /\n\s*\n/.test(gap)) continue;
    const lines = textLines(source.slice(doc.pos, doc.end));
    const line = file.getLineAndCharacterOfPosition(doc.pos).line + 1;
    if (lines.length > 2) {
      errors.push(
        `${line}: ${name}'s doc comment is ${lines.length} lines. Keep 2 at most: what a caller must rely on that the name and types don't say.`,
      );
    }
    const said = words(lines.join(" ")).filter((w) => !STOP.has(w));
    const named = new Set(words(name).map(stem));
    const repeated = said.filter((w) => named.has(stem(w))).length;
    if (said.length > 0 && said.length <= 8 && repeated * 2 >= said.length) {
      warnings.push(
        `${line}: ${name}'s doc comment mostly repeats its name. Delete it, or say what the name can't.`,
      );
    }
    if ((lines.join(" ").match(STATUS) ?? []).length >= 2) {
      warnings.push(
        `${line}: ${name}'s doc comment lists HTTP status codes. Tests and docs/api.md own those; keep only a surprise.`,
      );
    }
  }
  return { errors, warnings };
}

function main() {
  const files = execFileSync("git", ["ls-files", "*.ts", "*.tsx", "*.mjs", "*.js"], {
    cwd: ROOT,
    encoding: "utf8",
  })
    .split("\n")
    .filter(Boolean);
  let failed = false;
  for (const path of files) {
    const { errors, warnings } = commentProblems(path, readFileSync(join(ROOT, path), "utf8"));
    for (const w of warnings) console.warn(`warning ${path}:${w}`);
    for (const e of errors) console.error(`${path}:${e}`);
    if (errors.length) failed = true;
  }
  return failed ? 1 : 0;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  process.exit(main());
}
