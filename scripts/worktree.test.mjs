import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  firstFreePort,
  parseArgs,
  previewDatabaseUrl,
  seededSession,
  testDatabaseUrl,
  withExcludes,
  worktreePath,
} from "./worktree.mjs";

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

describe("previewDatabaseUrl", () => {
  it("names a preview database, never the test one, for the same branch", () => {
    const preview = previewDatabaseUrl("feat/friends-web");

    assert.match(
      preview,
      /^postgres:\/\/localhost:5432\/forkyou_v2_preview_feat_friends_web_[0-9a-f]{8}$/,
    );
    assert.notEqual(preview, testDatabaseUrl("feat/friends-web"));
  });

  it("stays within Postgres's 63 characters for a long branch", () => {
    const name = new URL(previewDatabaseUrl(`feat/${"a".repeat(80)}`)).pathname.slice(1);

    assert.ok(name.length <= 63, `${name} is ${name.length} characters`);
  });
});

describe("seededSession", () => {
  it("finds demo's session cookie in db:seed's output", () => {
    const output = "Seeded 4 users.\n\nBrowser login: …\n  fy_session = abc_DEF-123\n";

    assert.equal(seededSession(output), "abc_DEF-123");
  });

  it("is null when the output has none", () => {
    assert.equal(seededSession("Seeded 4 users."), null);
  });
});

describe("parseArgs", () => {
  it("takes --preview, at creation or for a worktree that exists", () => {
    assert.deepEqual(parseArgs(["feat/x", "--preview"]), {
      remove: false,
      preview: true,
      branch: "feat/x",
      from: "origin/main",
    });
  });

  it("refuses --preview with --remove, which drops the preview database anyway", () => {
    assert.deepEqual(parseArgs(["--remove", "feat/x", "--preview"]), {
      error: "--remove already drops the preview database",
    });
  });

  it("takes a branch, and --from and --remove", () => {
    assert.deepEqual(parseArgs(["feat/x"]), {
      remove: false,
      preview: false,
      branch: "feat/x",
      from: "origin/main",
    });
    assert.deepEqual(parseArgs(["feat/x", "--from", "main"]), {
      remove: false,
      preview: false,
      branch: "feat/x",
      from: "main",
    });
    assert.deepEqual(parseArgs(["--remove", "feat/x"]), {
      remove: true,
      preview: false,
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

describe("withExcludes", () => {
  it("adds the names it isn't excluding yet, under a note saying who wrote them", () => {
    assert.equal(
      withExcludes("# git's own comment\n", [".preview-session"]),
      "# git's own comment\n# Written by scripts/worktree.mjs\n/.preview-session\n",
    );
  });

  it("changes nothing when every name is already there", () => {
    const text = "/.test-database-url\n/.preview-session\n";
    assert.equal(withExcludes(text, [".test-database-url", ".preview-session"]), text);
  });

  it("starts a new line when the file doesn't end with one", () => {
    assert.equal(
      withExcludes("*.log", [".preview-session"]),
      "*.log\n# Written by scripts/worktree.mjs\n/.preview-session\n",
    );
  });
});
