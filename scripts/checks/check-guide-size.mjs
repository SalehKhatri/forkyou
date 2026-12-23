#!/usr/bin/env node
/**
 * Fails when either agent guide passes its line limit, in `pnpm lint:ci`. Both load into every
 * agent session, so each line costs every task, and a long file buries the rules that matter.
 *
 *   node scripts/checks/check-guide-size.mjs
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { repoRoot } from "../repo-root.mjs";

export const LIMITS = { "AGENTS.md": 80, "CLAUDE.md": 80 };

/** The problem with `file`'s `text`, or null when it fits its limit. */
export function sizeProblem(file, text) {
  const lines = text.endsWith("\n") ? text.split("\n").length - 1 : text.split("\n").length;
  const limit = LIMITS[file];
  if (limit === undefined || lines <= limit) return null;
  return `${file} has ${lines} lines (limit ${limit}). Move a rule to a check, a skill or docs: CLAUDE.md → Where a new rule goes.`;
}

function main() {
  const root = repoRoot();
  const problems = Object.keys(LIMITS)
    .map((file) => sizeProblem(file, readFileSync(join(root, file), "utf8")))
    .filter((p) => p !== null);
  for (const p of problems) console.error(p);
  return problems.length ? 1 : 0;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  process.exit(main());
}
