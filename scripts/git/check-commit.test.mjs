import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { branchProblem, changedLines, forbiddenPaths, titleProblem } from "./check-commit.mjs";

describe("titleProblem", () => {
  it("passes Conventional Commit titles, with or without a scope, breaking ones too", () => {
    const titles = [
      "feat(api): add presence heartbeat",
      "docs: one Agents section",
      "feat(shared)!: rename a field",
      "chore(deps): bump the minor-and-patch group",
    ];
    assert.deepEqual(titles.map(titleProblem), [null, null, null, null]);
  });
  it("passes git's own merge, revert and fixup lines", () => {
    assert.equal(titleProblem("Merge branch 'main' into feat/x"), null);
    assert.equal(titleProblem('Revert "feat(web): add x"'), null);
    assert.equal(titleProblem("fixup! feat(web): add x"), null);
  });
  it("refuses a title that isn't one, saying how to write it", () => {
    assert.match(titleProblem("Add presence heartbeat") ?? "", /type\(scope\): summary/);
  });
  it("refuses an unknown type or scope, listing the right ones", () => {
    assert.match(titleProblem("feature(api): x") ?? "", /^"feature" isn't a type/);
    assert.match(titleProblem("feat(server): x") ?? "", /^"server" isn't a scope/);
  });
  it("refuses a full stop at the end", () => {
    assert.equal(titleProblem("fix(web): stop the jump."), "Leave the full stop off the summary.");
  });
});

describe("branchProblem", () => {
  it("passes branches named for what they do, and Dependabot's", () => {
    const branches = ["feat/presence", "chore/lint-rules", "dependabot/npm_and_yarn/x-1.2"];
    assert.deepEqual(branches.map(branchProblem), [null, null, null]);
  });
  it("passes a detached HEAD, as during an interactive rebase or a bisect", () => {
    assert.equal(branchProblem(""), null);
  });
  it("refuses main and names without a known prefix", () => {
    assert.match(branchProblem("main") ?? "", /^Never commit to main/);
    assert.match(branchProblem("presence") ?? "", /should start with feat\//);
    assert.match(branchProblem("test/x") ?? "", /should start with/);
  });
});

describe("forbiddenPaths", () => {
  it("finds build output, caches and env files, but not .env.example", () => {
    const paths = [
      "apps/api/dist/index.js",
      "apps/web/.next/cache/x",
      ".turbo/cookies/1",
      "apps/api/.env",
      "apps/web/.env.local",
      ".DS_Store",
      ".idea/workspace.xml",
      "apps/api/.env.example",
      "apps/web/src/lib/env.ts",
      "docs/dist-notes.md",
    ];
    assert.deepEqual(forbiddenPaths(paths), [
      "apps/api/dist/index.js",
      "apps/web/.next/cache/x",
      ".turbo/cookies/1",
      "apps/api/.env",
      "apps/web/.env.local",
      ".DS_Store",
      ".idea/workspace.xml",
    ]);
  });
});

describe("changedLines", () => {
  it("adds up added and removed lines, leaving out lock files, migrations and binaries", () => {
    const numstat = [
      "10\t2\tapps/api/src/x.ts",
      "300\t40\tpnpm-lock.yaml",
      "50\t0\tapps/api/drizzle/meta/0012_snapshot.json",
      "20\t0\tapps/api/drizzle/0012_add_x.sql",
      "-\t-\tapps/web/public/a.png",
      "3\t3\tdocs/api.md",
    ].join("\n");
    assert.equal(changedLines(numstat), 18);
  });
});
