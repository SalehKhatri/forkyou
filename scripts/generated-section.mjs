/**
 * Shared by the doc generators (`scripts/gen-data-model.mjs`, `apps/api/scripts/gen-api-docs.ts`):
 * puts generated text between markers in a Markdown file, formatted by Biome, and checks a file is
 * up to date. Text outside the markers is hand-written and never touched.
 *
 *   <!-- generated:<name> start: run `pnpm docs:gen`, don't edit by hand -->
 *   …
 *   <!-- generated:<name> end -->
 */
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { relative } from "node:path";

const start = (name) =>
  `<!-- generated:${name} start: run \`pnpm docs:gen\`, don't edit by hand -->`;
const end = (name) => `<!-- generated:${name} end -->`;

const escapeRegExp = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** Every section's markers, with its name captured (exactly the text `start` and `end` write). */
const SECTION = new RegExp(
  `${escapeRegExp(start("@")).replace("@", "([\\w-]+)")}[\\s\\S]*?${escapeRegExp(end("@")).replace("@", "\\1")}`,
  "g",
);

/** `doc` with every generated section's text removed, markers kept: the hand-written part. */
export const handWritten = (doc) => doc.replace(SECTION, (_, name) => `${start(name)}${end(name)}`);

/** `doc` with the text between `name`'s markers replaced by `body`. Throws if the markers are missing. */
export function replaceSection(doc, name, body) {
  const from = doc.indexOf(start(name));
  const to = doc.indexOf(end(name));
  if (from === -1 || to === -1 || to < from) {
    throw new Error(`Missing or misplaced markers for generated section "${name}"`);
  }
  return `${doc.slice(0, from)}${start(name)}\n\n${body.trim()}\n\n${doc.slice(to)}`;
}

/** Markdown formatted as `pnpm lint:ci` expects, so a generated file passes Biome unchanged. */
export function formatMarkdown(text, file, root) {
  return execFileSync(
    "pnpm",
    ["exec", "biome", "format", `--stdin-file-path=${relative(root, file)}`],
    // stderr piped: Biome prints config notices there, and an error still throws with it attached.
    { cwd: root, input: text, encoding: "utf8", stdio: ["pipe", "pipe", "pipe"] },
  );
}

/**
 * Writes `sections` (name → body) into `file`, or with `check` only compares: returns false when
 * the file differs from what the generator would write. `format` is replaceable for tests.
 */
export function updateDoc({ file, root, sections, check, format = formatMarkdown }) {
  const current = readFileSync(file, "utf8");
  let next = current;
  for (const [name, body] of Object.entries(sections)) next = replaceSection(next, name, body);
  next = format(next, file, root);
  if (check) return next === current;
  if (next !== current) writeFileSync(file, next);
  return true;
}
