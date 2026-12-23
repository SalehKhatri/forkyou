/** For tests: throwaway git repositories, removed when the test file finishes. */
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after } from "node:test";

export function run(cwd, cmd, ...args) {
  return execFileSync(cmd, args, { cwd, encoding: "utf8", stdio: ["pipe", "pipe", "pipe"] });
}

function write(repo, path, text) {
  mkdirSync(dirname(join(repo, path)), { recursive: true });
  writeFileSync(join(repo, path), text);
}

function commit(repo, message) {
  run(repo, "git", "add", "-A");
  run(repo, "git", "commit", "-q", "-m", message);
}

/**
 * A branch `feat/x` cut from `main`, after which `main` gained a 50-line web change. The branch
 * changed `docs/a.md` (2 lines) and has `docs/b.md` (1 line) staged but not committed.
 */
export function forkedRepo() {
  const repo = mkdtempSync(join(tmpdir(), "forkyou-git-"));
  after(() => rmSync(repo, { recursive: true, force: true }));
  run(repo, "git", "init", "-q", "-b", "main");
  run(repo, "git", "config", "user.email", "ada@example.com");
  run(repo, "git", "config", "user.name", "ada");
  run(repo, "git", "config", "commit.gpgsign", "false");
  write(repo, "apps/web/src/page.tsx", "one\n");
  write(repo, "docs/a.md", "old\n");
  commit(repo, "start");
  run(repo, "git", "switch", "-q", "-c", "feat/x");
  write(repo, "docs/a.md", "new\n");
  commit(repo, "branch");
  run(repo, "git", "switch", "-q", "main");
  write(repo, "apps/web/src/page.tsx", `${"line\n".repeat(50)}`);
  commit(repo, "main moves on");
  run(repo, "git", "switch", "-q", "feat/x");
  write(repo, "docs/b.md", "staged\n");
  run(repo, "git", "add", "docs/b.md");
  return repo;
}
