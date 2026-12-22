#!/usr/bin/env node
/**
 * Fails unless a change touches only comments: what a comment sweep must pass before review. Each
 * changed file is parsed and printed without comments before and after (`commentOnly`, shared
 * with reviews-needed.mjs, so both decide alike); any other difference, or any other kind of
 * change (a new, deleted or non-code file), is named. A Markdown file may change only inside its
 * generated sections: some come from doc comments (`constants.ts` feeds docs/api.md), and
 * `pnpm lint:ci` proves those sections match the code.
 *
 *   node scripts/check-comments-only.mjs                     # against main, staged work included
 *   node scripts/check-comments-only.mjs --base origin/main
 */
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { handWritten } from "./generated-section.mjs";
import { commentOnly } from "./reviews-needed.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");

/**
 * What stops `changes` being a comments-only change, one `path: problem` string per file.
 * `before` or `after` is null for a file added or deleted since the base.
 */
export function sweepProblems(changes) {
  const problems = [];
  for (const { path, before, after } of changes) {
    if (before === null || after === null) {
      problems.push(`${path}: ${before === null ? "added" : "deleted"}. A sweep only edits files.`);
    } else if (path.endsWith(".md")) {
      if (handWritten(before) !== handWritten(after)) {
        problems.push(`${path}: changes text outside its generated sections.`);
      }
    } else if (!/\.(ts|tsx|js|mjs)$/.test(path)) {
      problems.push(`${path}: not TypeScript or JavaScript, so its comments can't be checked.`);
    } else if (!commentOnly(path, before, after)) {
      problems.push(`${path}: changes code, not only comments. Put that in its own PR.`);
    }
  }
  return problems;
}

function git(...args) {
  return execFileSync("git", args, {
    cwd: ROOT,
    encoding: "utf8",
    stdio: ["pipe", "pipe", "pipe"],
  });
}

function main(argv) {
  const i = argv.indexOf("--base");
  const base = i >= 0 ? (argv[i + 1] ?? "main") : "main";
  let from;
  try {
    // From where the branch left `base`, so what `base` gained since isn't counted as ours.
    from = git("merge-base", base, "HEAD").trim();
  } catch {
    console.error(`No common history with ${base}. Pass a branch or commit: --base origin/main.`);
    return 1;
  }
  // Against the working tree, as reviews-needed.mjs is: reviews run before the commit.
  const paths = git("diff", "--name-only", "--no-renames", from).split("\n").filter(Boolean);
  const atBase = (p) => {
    try {
      return git("show", `${from}:${p}`);
    } catch {
      return null;
    }
  };
  const read = (p) => (existsSync(join(ROOT, p)) ? readFileSync(join(ROOT, p), "utf8") : null);
  const problems = sweepProblems(
    paths.map((p) => ({ path: p, before: atBase(p), after: read(p) })),
  );
  for (const p of problems) console.error(p);
  if (!problems.length)
    console.log(`${paths.length} files changed against ${base}, comments only.`);
  return problems.length ? 1 : 0;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  process.exit(main(process.argv.slice(2)));
}
