import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { firstFreePort, parseArgs, testDatabaseUrl, worktreePath } from "./worktree.mjs";

describe("worktreePath", () => {
  it("puts a branch's worktree beside the repository, never inside it", () => {
    assert.equal(
      worktreePath("/home/ada/code/forkyou-v2", "feat/friends-web"),
      "/home/ada/code/forkyou-v2-worktrees/feat-friends-web",
    );
  });

  it("turns anything a folder name shouldn't have into dashes", () => {
    assert.equal(
      worktreePath("/repo/app", "fix/why: it broke"),
      "/repo/app-worktrees/fix-why-it-broke",
    );
    assert.equal(worktreePath("/repo/app", "chore/deps.v2"), "/repo/app-worktrees/chore-deps.v2");
  });

  it("refuses a branch name that leaves nothing to name the folder", () => {
    assert.throws(() => worktreePath("/repo/app", "///"), /Not a usable branch name/);
  });
});

describe("testDatabaseUrl", () => {
  const nameOf = (url) => new URL(url).pathname.slice(1);

  it("names a test database for the branch on the default test server", () => {
    assert.match(
      testDatabaseUrl("feat/Friends-Web"),
      /^postgres:\/\/localhost:5432\/forkyou_v2_test_feat_friends_web_[0-9a-f]{8}$/,
    );
  });

  it("gives the same branch the same name every time", () => {
    assert.equal(testDatabaseUrl("feat/x"), testDatabaseUrl("feat/x"));
  });

  it("keeps the server and credentials of the base it's given", () => {
    assert.match(
      testDatabaseUrl("fix/x", "postgres://forkyou:forkyou@db:5433/forkyou_v2_test"),
      /^postgres:\/\/forkyou:forkyou@db:5433\/forkyou_v2_test_fix_x_[0-9a-f]{8}$/,
    );
  });

  it("never gives two branches one database, even when their readable names match", () => {
    const long = `feat/${"friends-board-".repeat(6)}`;

    assert.notEqual(testDatabaseUrl("feat/friends-web"), testDatabaseUrl("feat/friends_web"));
    assert.notEqual(testDatabaseUrl(`${long}one`), testDatabaseUrl(`${long}two`));
  });

  it("stays within Postgres's 63 characters, still saying test", () => {
    const name = nameOf(testDatabaseUrl(`feat/${"a".repeat(80)}`));

    assert.ok(name.length <= 63, `${name} is ${name.length} characters`);
    assert.match(name, /^forkyou_v2_test_feat_a+_[0-9a-f]{8}$/);
  });
});

describe("parseArgs", () => {
  it("takes a branch, and --from and --remove", () => {
    assert.deepEqual(parseArgs(["feat/x"]), {
      remove: false,
      branch: "feat/x",
      from: "origin/main",
    });
    assert.deepEqual(parseArgs(["feat/x", "--from", "main"]), {
      remove: false,
      branch: "feat/x",
      from: "main",
    });
    assert.deepEqual(parseArgs(["--remove", "feat/x"]), {
      remove: true,
      branch: "feat/x",
      from: "origin/main",
    });
  });

  it("refuses unknown flags, --from with no ref, two branches or none, instead of guessing", () => {
    assert.deepEqual(parseArgs(["-h"]), { error: "Unknown option -h" });
    assert.deepEqual(parseArgs(["feat/x", "--from"]), {
      error: "--from needs a ref, like origin/main",
    });
    assert.deepEqual(parseArgs(["feat/x", "--from", "--remove"]), {
      error: "--from needs a ref, like origin/main",
    });
    assert.deepEqual(parseArgs(["a", "b"]), { error: "One branch at a time (got a and b)" });
    assert.deepEqual(parseArgs(["--remove"]), { error: "Which branch?" });
  });
});

describe("firstFreePort", () => {
  it("returns the first port that's free, starting where it's told", async () => {
    const taken = new Set([3100, 3101]);

    assert.equal(await firstFreePort(3100, async (port) => !taken.has(port)), 3102);
    assert.equal(await firstFreePort(3200, async () => true), 3200);
  });

  it("gives up after trying the number of ports it's told", async () => {
    await assert.rejects(
      firstFreePort(3100, async () => false, 3),
      /No free port in 3100–3102/,
    );
  });
});
