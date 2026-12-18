#!/usr/bin/env node
/**
 * A git worktree for one branch, ready to work in, so a branch never changes the checkout your
 * `pnpm dev` runs from (CLAUDE.md → Local environment notes). A branch with a migration would
 * otherwise break the running API until your dev database is migrated, and a second `next dev` or
 * `next build` would fight over `apps/web/.next`.
 *
 *   node scripts/worktree.mjs feat/friends-web            # create (from origin/main if new)
 *   node scripts/worktree.mjs feat/friends-web --from main # start a new branch from elsewhere
 *   node scripts/worktree.mjs --remove feat/friends-web   # remove it and its test database
 *
 * Worktrees live next to the repository, in `../<repo folder>-worktrees/<branch>`, so nothing inside
 * the repository (Biome, Vitest, editors' search) sees a second copy. Each gets its own test
 * database (`forkyou_v2_test_<branch>`, named in its gitignored `.test-database-url`), because API
 * tests empty every table and apply the branch's migrations: two branches sharing one would wipe
 * each other's rows. Creating one installs the dependencies, builds `packages/shared` and prints a
 * free port for the web app. Nothing here touches your dev database.
 */
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { basename, dirname, join } from "node:path";
import { pathToFileURL } from "node:url";

const DEFAULT_TEST_DB = "postgres://localhost:5432/forkyou_v2_test";
const USAGE = "Usage: node scripts/worktree.mjs [--remove] <branch> [--from <ref>]";

/** A branch name as a folder name: `feat/friends` → `feat-friends`. */
export function folderName(branch) {
  const name = branch.replace(/[^A-Za-z0-9._-]+/g, "-").replace(/^-+|-+$/g, "");
  if (!name) throw new Error(`Not a usable branch name: "${branch}"`);
  return name;
}

/** Where a branch's worktree goes: `<parent>/<repo folder>-worktrees/<folder name>`. */
export function worktreePath(repoDir, branch) {
  return join(dirname(repoDir), `${basename(repoDir)}-worktrees`, folderName(branch));
}

/**
 * The worktree's own test database, on the same server as the default one. The name keeps "test"
 * (the test setup refuses any other), stays within Postgres's 63 characters, and ends with a hash
 * of the whole branch name: the readable part alone could be the same for two branches
 * (`friends-web` and `friends_web`, or two long names cut short), and removing one worktree would
 * then drop the other's database.
 */
export function testDatabaseUrl(branch, base = DEFAULT_TEST_DB) {
  const url = new URL(base);
  const readable = folderName(branch)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .slice(0, 38)
    .replace(/_+$/, "");
  const hash = createHash("sha1").update(branch).digest("hex").slice(0, 8);
  url.pathname = `/forkyou_v2_test_${readable}_${hash}`;
  return url.toString();
}

/** The first port from `start` that `isFree` accepts, trying `tries` ports. */
export async function firstFreePort(start, isFree, tries = 50) {
  for (let port = start; port < start + tries; port++) {
    if (await isFree(port)) return port;
  }
  throw new Error(`No free port in ${start}–${start + tries - 1}`);
}

/**
 * `{ remove, branch, from }` from the command line, or `{ error }`. Anything starting with `-`
 * other than the known flags is refused rather than taken for a branch name.
 */
export function parseArgs(argv) {
  const args = { remove: false, branch: null, from: "origin/main" };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--remove") args.remove = true;
    else if (arg === "--from") {
      const ref = argv[++i];
      if (!ref || ref.startsWith("-")) return { error: "--from needs a ref, like origin/main" };
      args.from = ref;
    } else if (arg.startsWith("-")) return { error: `Unknown option ${arg}` };
    else if (args.branch) return { error: `One branch at a time (got ${args.branch} and ${arg})` };
    else args.branch = arg;
  }
  if (!args.branch) return { error: "Which branch?" };
  return args;
}

/** Whether nothing listens on `port` on this machine. */
function portIsFree(port) {
  return new Promise((resolve) => {
    const server = createServer();
    server.once("error", () => resolve(false));
    server.listen(port, () => server.close(() => resolve(true)));
  });
}

const git = (cwd, ...args) =>
  execFileSync("git", args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
const run = (cwd, cmd, args) => execFileSync(cmd, args, { cwd, stdio: "inherit" });

function branchExists(repo, branch) {
  for (const ref of [`refs/heads/${branch}`, `refs/remotes/origin/${branch}`]) {
    try {
      git(repo, "rev-parse", "--verify", "--quiet", ref);
      return true;
    } catch {}
  }
  return false;
}

/** The branch checked out in the worktree at `path`, or null if no worktree is there. */
function branchAt(repo, path) {
  const blocks = git(repo, "worktree", "list", "--porcelain").split("\n\n");
  const block = blocks.find((b) => b.split("\n")[0] === `worktree ${path}`);
  if (!block) return null;
  const head = block.split("\n").find((line) => line.startsWith("branch "));
  return head ? head.slice("branch refs/heads/".length) : "(detached)";
}

/**
 * Creates or drops a database with the API's own Postgres driver, through the default test
 * database (which always exists), so no `createdb` or `psql` is needed.
 */
function database(cwd, action, url) {
  const name = new URL(url).pathname.slice(1);
  const statement =
    action === "create"
      ? `create database "${name}"`
      : `drop database if exists "${name}" with (force)`;
  const admin = process.env.TEST_DATABASE_URL ?? DEFAULT_TEST_DB;
  run(cwd, "pnpm", [
    "--silent",
    "--filter",
    "@forkyou/api",
    "exec",
    "node",
    "--input-type=module",
    "-e",
    `import postgres from "postgres";
     const sql = postgres(${JSON.stringify(admin)}, { onnotice: () => {} });
     try { await sql.unsafe(${JSON.stringify(statement)}); } finally { await sql.end(); }`,
  ]);
}

async function create(repo, { branch, from }) {
  const path = worktreePath(repo, branch);
  if (existsSync(path)) {
    console.error(
      `${path} already exists. If an earlier run stopped partway, remove it and start again:\n` +
        `  node scripts/worktree.mjs --remove ${branch}`,
    );
    process.exit(1);
  }

  git(repo, "fetch", "--quiet", "origin");
  if (branchExists(repo, branch)) git(repo, "worktree", "add", path, branch);
  // --no-track: a new branch mustn't track origin/main, or a plain `git push` would aim at main.
  else git(repo, "worktree", "add", "--no-track", "-b", branch, path, from);

  try {
    run(path, "pnpm", ["install", "--frozen-lockfile", "--prefer-offline"]);
    // Consumers import shared's compiled dist (AGENTS.md → Contract first).
    run(path, "pnpm", ["--filter", "@forkyou/shared", "build"]);
    const testDb = testDatabaseUrl(branch);
    database(path, "create", testDb);
    writeFileSync(join(path, ".test-database-url"), `${testDb}\n`);
  } catch (error) {
    console.error(
      `\nSetting up ${path} failed partway (${error.message.split("\n")[0]}).` +
        `\nRemove it and try again:  node scripts/worktree.mjs --remove ${branch}`,
    );
    process.exit(1);
  }

  const port = await firstFreePort(3100, portIsFree);
  console.log(`
Worktree ready: ${path}  (branch ${branch})

  cd ${path}
  pnpm check                                   # API tests use this worktree's own test database
  API_URL=http://localhost:4000 pnpm --filter @forkyou/web exec next dev -p ${port}
                                               # this branch's web against your running API

Your checkout, its pnpm dev and your dev database are untouched: a migration on this branch runs
only against this worktree's test database. Remove the worktree (and that database) when done:

  node scripts/worktree.mjs --remove ${branch}
`);
}

function remove(repo, { branch }) {
  const path = worktreePath(repo, branch);
  const there = branchAt(repo, path);
  if (there === null) {
    console.error(`No worktree for ${branch} at ${path}.`);
    process.exit(1);
  }
  // Two branch names can share a folder name (feat/a-b and feat-a/b); never remove the other one.
  if (there !== branch) {
    console.error(`${path} holds ${there}, not ${branch}. Nothing removed.`);
    process.exit(1);
  }
  // The script's own file goes first: a branch from before .gitignore listed it would show it as
  // untracked, and git would refuse. Anything else uncommitted still makes git refuse, so no work
  // is lost; the file is put back if it does.
  const marker = join(path, ".test-database-url");
  const saved = existsSync(marker) ? readFileSync(marker, "utf8") : null;
  rmSync(marker, { force: true });
  try {
    git(repo, "worktree", "remove", path);
  } catch (error) {
    if (saved !== null) writeFileSync(marker, saved);
    throw error;
  }
  database(repo, "drop", testDatabaseUrl(branch));
  console.log(`Removed ${path} and its test database. The branch ${branch} is kept.`);
}

async function main(argv) {
  const args = parseArgs(argv);
  if (args.error) {
    console.error(`${args.error}\n${USAGE}`);
    process.exit(2);
  }
  // The main checkout, even when this runs from inside another worktree.
  const repo = dirname(
    git(process.cwd(), "rev-parse", "--path-format=absolute", "--git-common-dir"),
  );
  if (args.remove) remove(repo, args);
  else await create(repo, args);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  main(process.argv.slice(2)).catch((error) => {
    console.error((error.stderr?.toString() || error.message).trim());
    process.exit(1);
  });
}
