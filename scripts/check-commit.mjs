#!/usr/bin/env node
/**
 * Checks a commit or pull request against CLAUDE.md → Git: a Conventional Commit title, a branch
 * named for what it does (never `main`), and no build output or env files. The commit hooks run it
 * on every commit; CI runs it on the PR's title and branch, since we squash-merge and the PR title
 * becomes the commit on `main`.
 *
 *   node scripts/check-commit.mjs --message <file>        # commit-msg hook: the first line
 *   node scripts/check-commit.mjs --staged                # pre-commit hook: branch and paths
 *   node scripts/check-commit.mjs --title "<t>" --branch "<b>"   # CI, for a pull request
 *   node scripts/check-commit.mjs --size <base>...<head>   # CI: warns past about 400 lines
 */
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

export const TYPES = [
  "feat",
  "fix",
  "docs",
  "chore",
  "refactor",
  "test",
  "perf",
  "ci",
  "build",
  "revert",
];
export const SCOPES = ["api", "web", "shared", "ci", "docs", "vscode", "deps"];
export const BRANCH_PREFIXES = ["feat", "fix", "docs", "chore", "refactor"];

/** What's wrong with a commit or PR title, or null. Git's own merge and fixup lines pass. */
export function titleProblem(title) {
  if (/^(Merge |Revert "|fixup! |squash! |amend! )/.test(title)) return null;
  const match = /^(\w+)(?:\(([\w-]+)\))?(!)?: (.+)$/.exec(title);
  if (!match) {
    return `"${title}" isn't a Conventional Commit. Write it as type(scope): summary, e.g. "feat(api): add presence heartbeat".`;
  }
  const [, type, scope, , summary = ""] = match;
  if (!TYPES.includes(type ?? ""))
    return `"${type}" isn't a type. Use one of: ${TYPES.join(", ")}.`;
  if (scope && !SCOPES.includes(scope)) {
    return `"${scope}" isn't a scope. Use one of: ${SCOPES.join(", ")}, or none.`;
  }
  if (/[.]$/.test(summary)) return "Leave the full stop off the summary.";
  return null;
}

/**
 * What's wrong with a branch name, or null. Dependabot's branches pass: it names them itself and
 * can't be told otherwise. So does no branch at all (a detached HEAD).
 */
export function branchProblem(branch) {
  // No branch: a detached HEAD, as during `git rebase -i` or `git bisect`. Those commits land on a
  // branch that was checked when it was made.
  if (branch === "") return null;
  if (branch === "main") {
    return "Never commit to main: make a branch (feat/…, fix/…, docs/…, chore/…, refactor/…).";
  }
  if (branch.startsWith("dependabot/")) return null;
  const prefix = branch.split("/")[0] ?? "";
  if (!branch.includes("/") || !BRANCH_PREFIXES.includes(prefix)) {
    return `Branch "${branch}" should start with ${BRANCH_PREFIXES.map((p) => `${p}/`).join(", ")} so its purpose is clear.`;
  }
  return null;
}

/** Staged paths that must never be committed: build output, caches, env, editor and OS files. */
export function forbiddenPaths(paths) {
  return paths.filter(
    (p) =>
      /(^|\/)(dist|\.next|\.turbo|\.idea)\//.test(p) ||
      /(^|\/)(\.DS_Store|Thumbs\.db)$/.test(p) ||
      (/(^|\/)\.env(\.|$)/.test(p) && !p.endsWith(".env.example")),
  );
}

/** Files whose changed lines don't count towards a PR's size: generated or lock files. */
const GENERATED = [
  /^pnpm-lock\.yaml$/,
  /(^|\/)drizzle\/meta\//,
  /^apps\/api\/drizzle\/\d+_.*\.sql$/,
];

/** Changed lines in `git diff --numstat` output, generated files left out (binary files count 0). */
export function changedLines(numstat) {
  return numstat
    .split("\n")
    .filter(Boolean)
    .map((l) => l.split("\t"))
    .filter(([, , path = ""]) => !GENERATED.some((g) => g.test(path)))
    .reduce((sum, [added, removed]) => sum + (Number(added) || 0) + (Number(removed) || 0), 0);
}

/** About how big a reviewable PR gets (CLAUDE.md → Git); past it CI warns, it doesn't fail. */
export const PR_SIZE = 400;

function git(...args) {
  return execFileSync("git", args, { encoding: "utf8" }).trim();
}

function main(argv) {
  const value = (flag) => {
    const i = argv.indexOf(flag);
    return i >= 0 ? argv[i + 1] : undefined;
  };
  const problems = [];
  const message = value("--message");
  const title = message ? readFileSync(message, "utf8").split("\n")[0] : value("--title");
  if (title !== undefined) problems.push(titleProblem(title));
  if (argv.includes("--staged")) {
    problems.push(branchProblem(git("branch", "--show-current")));
    const staged = git("diff", "--cached", "--name-only", "--diff-filter=AR").split("\n");
    for (const p of forbiddenPaths(staged.filter(Boolean))) {
      problems.push(
        `${p} must never be committed (build output, a cache, an env, editor or OS file).`,
      );
    }
  }
  const branch = value("--branch");
  if (branch !== undefined) problems.push(branchProblem(branch));
  const range = value("--size");
  if (range !== undefined) {
    const lines = changedLines(git("diff", "--numstat", range));
    // A GitHub Actions warning: shown on the PR, never failing it.
    if (lines > PR_SIZE)
      console.log(
        `::warning::${lines} changed lines (generated files aside), over the ~${PR_SIZE} CLAUDE.md asks for. Say why in the PR, or split it.`,
      );
    else console.log(`${lines} changed lines.`);
  }
  if (
    title === undefined &&
    branch === undefined &&
    range === undefined &&
    !argv.includes("--staged")
  ) {
    console.error(
      'Usage: check-commit.mjs --message <file> | --staged | --title "<t>" --branch "<b>"',
    );
    return 2;
  }
  const found = problems.filter(Boolean);
  for (const p of found) console.error(p);
  if (found.length)
    console.error("\nCLAUDE.md → Git and pull requests. Don't skip the hook with --no-verify.");
  return found.length ? 1 : 0;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  process.exit(main(process.argv.slice(2)));
}
