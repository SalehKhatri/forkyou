#!/usr/bin/env node
/**
 * Checks the GitHub Actions workflows against CLAUDE.md → CI/CD, in `pnpm lint:ci`:
 * - each one sets `permissions:` at the top, so a job gets only what it's given;
 * - actions are pinned: a major version for `actions/*` and `docker/*`, a commit SHA for anyone
 *   else, whose tags can be moved under us;
 * - no `continue-on-error: true`, which lets a failing step look green;
 * - every secret a workflow reads is documented in docs/deployment.md.
 *
 *   node scripts/check-workflows.mjs
 */
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
/** Owners whose major-version tags we trust; anyone else's action is pinned to a commit. */
const TRUSTED = ["actions", "docker"];

/** What's wrong with one workflow file's text, as `line: problem` strings. */
export function workflowProblems(text, documented = "") {
  const problems = [];
  if (!/^permissions:/m.test(text)) {
    problems.push(
      "1: no top-level `permissions:`. Add `permissions: contents: read` (and only what a job needs).",
    );
  }
  text.split("\n").forEach((line, i) => {
    const at = i + 1;
    if (/^\s*permissions:\s*["']?write-all\b/.test(line)) {
      problems.push(`${at}: write-all grants everything. List only what the job needs.`);
    }
    // `uses:` as a list item, a key, or inside a flow mapping (`- { uses: x }`); quotes stripped.
    const uses = /(?:^\s*(?:-\s+)?|\{\s*)uses:\s*["']?([^\s"'#,}]+)/.exec(line)?.[1];
    if (uses && !uses.startsWith("./")) {
      const [action = "", ref = ""] = uses.split("@");
      const owner = action.split("/")[0] ?? "";
      const sha = /^[0-9a-f]{40}$/.test(ref);
      if (action.startsWith("docker://")) {
        if (!/^sha256:[0-9a-f]{64}$/.test(ref)) {
          problems.push(
            `${at}: pin ${action} by its digest (@sha256:…): an image tag can be moved.`,
          );
        }
      } else if (TRUSTED.includes(owner) ? !sha && !/^v\d+$/.test(ref) : !sha) {
        problems.push(
          TRUSTED.includes(owner)
            ? `${at}: pin ${action} to a major version (@v7) or a commit SHA, not @${ref}.`
            : `${at}: pin ${action} to a full commit SHA with the version in a comment (@<sha> # v6.1.1): a tag can be moved.`,
        );
      }
    }
    // Any value but false: true, "true" or an expression can all hide a failure.
    if (/^\s*continue-on-error:\s*(?!["']?false["']?\s*(#|$))\S/.test(line)) {
      problems.push(
        `${at}: continue-on-error lets a failing step look green. Fix the step instead.`,
      );
    }
    if (/^\s*secrets:\s*inherit\b/.test(line)) {
      problems.push(`${at}: pass a reusable workflow only the secrets it needs, not inherit.`);
    }
    const reads = line.matchAll(/secrets(?:\.([A-Za-z0-9_]+)|\[\s*["']([^"']+)["']\s*\])/g);
    for (const [, dotted, bracketed] of reads) {
      const name = dotted ?? bracketed ?? "";
      // Named as a whole, in backticks, not just mentioned: `API` is in the doc for other reasons.
      if (name !== "GITHUB_TOKEN" && !documented.includes(`\`${name}\``)) {
        problems.push(
          `${at}: secret ${name} isn't in docs/deployment.md. Document its name (in backticks), purpose and where it's set.`,
        );
      }
    }
  });
  return problems;
}

function main() {
  const dir = join(ROOT, ".github", "workflows");
  const documented = readFileSync(join(ROOT, "docs", "deployment.md"), "utf8");
  let failed = false;
  for (const file of readdirSync(dir).filter((f) => /\.ya?ml$/.test(f))) {
    for (const problem of workflowProblems(readFileSync(join(dir, file), "utf8"), documented)) {
      console.error(`.github/workflows/${file}:${problem}`);
      failed = true;
    }
  }
  return failed ? 1 : 0;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  process.exit(main());
}
