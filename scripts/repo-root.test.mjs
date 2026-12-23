import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, describe, it } from "node:test";
import { repoRoot } from "./repo-root.mjs";

const work = mkdtempSync(join(tmpdir(), "forkyou-repo-root-"));
after(() => rmSync(work, { recursive: true, force: true }));

describe("repoRoot", () => {
  it("finds this repository from the scripts folder", () => {
    assert.equal(existsSync(join(repoRoot(), "pnpm-workspace.yaml")), true);
  });

  it("walks up from a nested folder to the one holding pnpm-workspace.yaml", () => {
    const root = join(work, "repo");
    const nested = join(root, "scripts", "checks");
    mkdirSync(nested, { recursive: true });
    writeFileSync(join(root, "pnpm-workspace.yaml"), "packages: []\n");
    assert.equal(repoRoot(nested), root);
  });

  it("throws when no folder above has pnpm-workspace.yaml", () => {
    const lonely = join(work, "lonely");
    mkdirSync(lonely);
    assert.throws(() => repoRoot(lonely), /No pnpm-workspace.yaml at or above/);
  });
});
