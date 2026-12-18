#!/usr/bin/env node
/**
 * A git worktree for one branch, ready to work in, so a branch never changes the checkout your
 * `pnpm dev` runs from (CLAUDE.md → Local environment notes). A branch with a migration would
 * otherwise break the running API until your dev database is migrated, and a second `next dev` or
 * `next build` would fight over `apps/web/.next`.
 *
 *   node scripts/worktree.mjs feat/friends-web            # create (from origin/main if new)
 *   node scripts/worktree.mjs feat/friends-web --from main # start a new branch from elsewhere
 *   node scripts/worktree.mjs feat/friends-web --preview  # also a seeded database to run it on
 *   node scripts/worktree.mjs --remove feat/friends-web   # remove it and its databases
 *
 * Worktrees live next to the repository, in `../<repo folder>-worktrees/<branch>`, so nothing inside
 * the repository (Biome, Vitest, editors' search) sees a second copy. Each gets its own test
 * database (`forkyou_v2_test_<branch>_<hash>`, named in its gitignored `.test-database-url`), because API
 * tests empty every table and apply the branch's migrations: two branches sharing one would wipe
 * each other's rows. Creating one installs the dependencies, builds `packages/shared` and prints a
 * free port for the web app. Nothing here touches your dev database.
 *
 * `--preview` (at creation, or later on an existing worktree) adds a second database for running
 * the branch's own API and web app, to look at a change before it's merged: migrated with the
 * branch's migrations and seeded with the demo users (`forkyou_v2_preview_<branch>_<hash>`, named
 * in `.preview-database-url`). It's never the test database, because tests empty that one while
 * you look. The seed's session cookie for `demo` goes in `.preview-session` (only you can read it),
 * for signing in and for the `verify-ui` sweep's `--session-file`; it's never printed. Running
 * `--preview` again applies the branch's newer migrations to it.
 *
 * The files the script writes are also listed in the repository's shared `info/exclude`, so a
 * branch cut before `.gitignore` named them can't commit a session token by accident.
 */
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { basename, dirname, join } from "node:path";
import { pathToFileURL } from "node:url";

const DEFAULT_TEST_DB = "postgres://localhost:5432/forkyou_v2_test";
const USAGE = "Usage: node scripts/worktree.mjs [--remove] <branch> [--from <ref>] [--preview]";
/** Files this script writes in a worktree; all gitignored, and in `info/exclude` too. */
const TEST_DB_FILE = ".test-database-url";
const PREVIEW_DB_FILE = ".preview-database-url";
const PREVIEW_SESSION_FILE = ".preview-session";
const SCRIPT_FILES = [TEST_DB_FILE, PREVIEW_DB_FILE, PREVIEW_SESSION_FILE];

/**
 * `exclude` (the text of `.git/info/exclude`) with a line for each name it doesn't list yet, or
 * unchanged. Git reads this file in every worktree, whatever the branch's `.gitignore` says.
 */
export function withExcludes(exclude, names) {
  const listed = new Set(exclude.split("\n").map((line) => line.trim()));
  const missing = names.map((name) => `/${name}`).filter((line) => !listed.has(line));
  if (missing.length === 0) return exclude;
  const base = exclude === "" || exclude.endsWith("\n") ? exclude : `${exclude}\n`;
  return `${base}# Written by scripts/worktree.mjs\n${missing.join("\n")}\n`;
}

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
 * A database of the branch's own, `forkyou_v2_<kind>_<branch>`, on the same server as the default
 * test database. The name stays within Postgres's 63 characters and ends with a hash of the whole
 * branch name: the readable part alone could be the same for two branches (`friends-web` and
 * `friends_web`, or two long names cut short), and removing one worktree would then drop the
 * other's database.
 */
function branchDatabaseUrl(kind, branch, base) {
  const url = new URL(base);
  const prefix = `forkyou_v2_${kind}_`;
  const readable = folderName(branch)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .slice(0, 63 - prefix.length - 9)
    .replace(/_+$/, "");
  const hash = createHash("sha1").update(branch).digest("hex").slice(0, 8);
  url.pathname = `/${prefix}${readable}_${hash}`;
  return url.toString();
}

/** The worktree's own test database; the name keeps "test", which the test setup requires. */
export function testDatabaseUrl(branch, base = DEFAULT_TEST_DB) {
  return branchDatabaseUrl("test", branch, base);
}

/** The worktree's preview database, for running its API and web app (`--preview`). */
export function previewDatabaseUrl(branch, base = DEFAULT_TEST_DB) {
  return branchDatabaseUrl("preview", branch, base);
}

/** The `demo` session cookie from `db:seed`'s output, or null if it isn't there. */
export function seededSession(output) {
  return /fy_session = (\S+)/.exec(output)?.[1] ?? null;
}

/** The first port from `start` that `isFree` accepts, trying `tries` ports. */
export async function firstFreePort(start, isFree, tries = 50) {
  for (let port = start; port < start + tries; port++) {
    if (await isFree(port)) return port;
  }
  throw new Error(`No free port in ${start}–${start + tries - 1}`);
}

/**
 * `{ remove, preview, branch, from }` from the command line, or `{ error }`. Anything starting
 * with `-` other than the known flags is refused rather than taken for a branch name.
 */
export function parseArgs(argv) {
  const args = { remove: false, preview: false, branch: null, from: "origin/main" };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--remove") args.remove = true;
    else if (arg === "--preview") args.preview = true;
    else if (arg === "--from") {
      const ref = argv[++i];
      if (!ref || ref.startsWith("-")) return { error: "--from needs a ref, like origin/main" };
      args.from = ref;
    } else if (arg.startsWith("-")) return { error: `Unknown option ${arg}` };
    else if (args.branch) return { error: `One branch at a time (got ${args.branch} and ${arg})` };
    else args.branch = arg;
  }
  if (!args.branch) return { error: "Which branch?" };
  if (args.remove && args.preview) return { error: "--remove already drops the preview database" };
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
const run = (cwd, cmd, args, env) =>
  execFileSync(cmd, args, { cwd, stdio: "inherit", env: env && { ...process.env, ...env } });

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

/** Lists the script's files in the repository's shared `info/exclude` (see `withExcludes`). */
function excludeScriptFiles(repo) {
  const file = join(
    git(repo, "rev-parse", "--path-format=absolute", "--git-common-dir"),
    "info",
    "exclude",
  );
  const before = existsSync(file) ? readFileSync(file, "utf8") : "";
  const after = withExcludes(before, SCRIPT_FILES);
  if (after === before) return;
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, after);
}

/** Applies this worktree's migrations to its preview database (safe to repeat). */
function migratePreview(path, url) {
  // The process environment wins over apps/api/.env, so this reaches the preview database only.
  run(path, "pnpm", ["--filter", "@forkyou/api", "db:migrate"], { DATABASE_URL: url });
}

/**
 * Creates the preview database, migrates it with this worktree's migrations, seeds the demo users
 * into it, and keeps the seed's `demo` session in a file only you can read. Never prints a token.
 */
function setUpPreview(path, branch) {
  const url = previewDatabaseUrl(branch);
  // Start clean: a run that failed partway leaves the database without its file, and it holds
  // nothing worth keeping.
  database(path, "drop", url);
  database(path, "create", url);
  migratePreview(path, url);
  const output = execFileSync("pnpm", ["--silent", "--filter", "@forkyou/api", "db:seed"], {
    cwd: path,
    encoding: "utf8",
    env: { ...process.env, DATABASE_URL: url },
  });
  const session = seededSession(output);
  if (!session) throw new Error("db:seed printed no session");
  writeFileSync(join(path, PREVIEW_DB_FILE), `${url}\n`);
  writeFileSync(join(path, PREVIEW_SESSION_FILE), `${session}\n`, { mode: 0o600 });
}

/**
 * How to run this worktree's API and web app on its preview database, on ports free right now (so
 * not the ones its servers use, if they already run).
 */
async function previewCommands(path) {
  const api = await firstFreePort(4200, portIsFree);
  const web = await firstFreePort(3100, portIsFree);
  return `
  # This branch's API and web app on its preview database (demo users seeded), on free ports:
  DATABASE_URL=$(cat ${PREVIEW_DB_FILE}) PORT=${api} WEB_URL=http://localhost:${web} \\
    pnpm --filter @forkyou/api dev
  API_URL=http://localhost:${api} pnpm --filter @forkyou/web exec next dev -p ${web}
  # Signed in as demo: the cookie fy_session is in ${join(path, PREVIEW_SESSION_FILE)}
  # (the verify-ui sweep: --base http://localhost:${web} --session-file ${PREVIEW_SESSION_FILE})
`;
}

async function create(repo, { branch, from, preview }) {
  const path = worktreePath(repo, branch);
  excludeScriptFiles(repo);
  // --preview on a worktree that already exists adds the preview database to it, or brings the
  // one it has up to date with the branch's migrations.
  if (existsSync(path) && preview && branchAt(repo, path) === branch) {
    const file = join(path, PREVIEW_DB_FILE);
    try {
      if (existsSync(file)) {
        migratePreview(path, readFileSync(file, "utf8").trim());
        console.log(`${path}'s preview database is up to date.${await previewCommands(path)}`);
        return;
      }
      setUpPreview(path, branch);
    } catch {
      // The failing command has already printed why, above.
      console.error("\nSetting up the preview database failed: the output above says why.");
      process.exit(1);
    }
    console.log(`Preview database ready for ${path}.${await previewCommands(path)}`);
    return;
  }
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
    writeFileSync(join(path, TEST_DB_FILE), `${testDb}\n`);
    if (preview) setUpPreview(path, branch);
  } catch {
    // The failing command has already printed why, above.
    console.error(
      `\nSetting up ${path} failed partway: the output above says why.` +
        `\nRemove it and try again:  node scripts/worktree.mjs --remove ${branch}`,
    );
    process.exit(1);
  }

  const port = await firstFreePort(3100, portIsFree);
  console.log(`
Worktree ready: ${path}  (branch ${branch})

  cd ${path}
  pnpm check                                   # API tests use this worktree's own test database${
    preview
      ? ""
      : `
  API_URL=http://localhost:4000 pnpm --filter @forkyou/web exec next dev -p ${port}
                                               # this branch's web against your running API`
  }

Your checkout, its pnpm dev and your dev database are untouched: a migration on this branch runs
only against this worktree's own databases.${preview ? await previewCommands(path) : ""}
Remove the worktree (and its databases) when done:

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
  // The script's own files go first: a branch from before .gitignore listed them would show them as
  // untracked, and git would refuse. Anything else uncommitted still makes git refuse, so no work
  // is lost; the files are put back if it does.
  const saved = SCRIPT_FILES.flatMap((name) => {
    const file = join(path, name);
    if (!existsSync(file)) return [];
    const kept = { file, text: readFileSync(file, "utf8") };
    rmSync(file);
    return [kept];
  });
  try {
    git(repo, "worktree", "remove", path);
  } catch (error) {
    for (const { file, text } of saved) writeFileSync(file, text, { mode: 0o600 });
    throw error;
  }
  database(repo, "drop", testDatabaseUrl(branch));
  database(repo, "drop", previewDatabaseUrl(branch));
  console.log(`Removed ${path} and its databases. The branch ${branch} is kept.`);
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
