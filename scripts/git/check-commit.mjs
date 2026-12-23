#!/usr/bin/env node
/**
 * Checks a commit or pull request: a Conventional Commit title, a branch named for what it does
 * (never `main`), and no build output or env files. The commit hooks run it on every commit; CI
 * runs it on the PR's title and branch, since we squash-merge and the PR title becomes the commit
 * on `main`.
 *
 *   node scripts/git/check-commit.mjs --message <file>        # commit-msg hook: the first line
 *   node scripts/git/check-commit.mjs --staged                # pre-commit hook: branch and paths
 *   node scripts/git/check-commit.mjs --title "<t>" --branch "<b>"   # CI, for a pull request
 *   node scripts/git/check-commit.mjs --size <base>...<head>   # CI: warns past about 400 lines
 *   node scripts/git/check-commit.mjs --size main             # locally, uncommitted work included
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

/** Git's own merge and fixup lines pass. */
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

/** Dependabot's branches pass: it names them itself and can't be told otherwise. */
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

export function forbiddenPaths(paths) {
  return paths.filter(
    (p) =>
      /(^|\/)(dist|\.next|\.turbo|\.idea)\//.test(p) ||
      /(^|\/)(\.DS_Store|Thumbs\.db)$/.test(p) ||
      (/(^|\/)\.env(\.|$)/.test(p) && !p.endsWith(".env.example")),
  );
}

/** Not counted in a PR's size. */
const GENERATED = [
  /^pnpm-lock\.yaml$/,
  /(^|\/)drizzle\/meta\//,
  /^apps\/api\/drizzle\/\d+_.*\.sql$/,
];

/** Generated files left out; binary files count 0. */
export function changedLines(numstat) {
  return numstat
    .split("\n")
    .filter(Boolean)
    .map((l) => l.split("\t"))
    .filter(([, , path = ""]) => !GENERATED.some((g) => g.test(path)))
    .reduce((sum, [added, removed]) => sum + (Number(added) || 0) + (Number(removed) || 0), 0);
}

/** About how big a reviewable PR gets; past it CI warns, it doesn't fail. */
export const PR_SIZE = 400;

function git(...args) {
  return execFileSync("git", args, { encoding: "utf8" }).trim();
}

/** A bare base counts from the merge-base to the working tree: from its tip, a merge into it after
 * the branch was cut would count as this branch's lines. A `base...head` range is used as given. */
export function sizeOf(range, cwd = process.cwd()) {
  const run = (...args) =>
    execFileSync("git", args, { cwd, encoding: "utf8", stdio: ["pipe", "pipe", "pipe"] }).trim();
  if (range.includes("...")) return changedLines(run("diff", "--numstat", range));
  // A two-dot range counts what the base gained since the branch left it.
  if (range.includes(".."))
    throw new Error(`Use three dots (base...head) or a bare base, not "${range}".`);
  let from;
  try {
    from = run("merge-base", range, "HEAD");
  } catch {
    throw new Error(`${range} isn't a branch or commit that shares history with HEAD.`);
  }
  return changedLines(run("diff", "--numstat", from));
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
    let lines;
    try {
      lines = sizeOf(range);
    } catch (e) {
      console.error(e.message);
      return 2;
    }
    // A GitHub Actions warning: shown on the PR, never failing it.
    if (lines > PR_SIZE)
      console.log(
        `::warning::${lines} changed lines (generated files aside), over ~${PR_SIZE}: small PRs get reviewed properly. Say why in the PR, or split it.`,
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
    console.error(
      "\nDon't skip the hook with --no-verify: it keeps secrets out of a public repository.",
    );
  return found.length ? 1 : 0;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  process.exit(main(process.argv.slice(2)));
}
