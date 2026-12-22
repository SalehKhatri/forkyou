import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after, describe, it } from "node:test";
import { fileURLToPath } from "node:url";

/**
 * Proves each project lint rule in biome.json (and its GritQL plugins in biome/) fires where it
 * should and stays quiet where it's allowed. Each case is a file linted at a real repo path in a
 * temporary copy of the config, since the rules are scoped by path.
 */

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const BIOME = join(ROOT, "node_modules", ".bin", "biome");
const work = mkdtempSync(join(tmpdir(), "forkyou-lint-rules-"));
after(() => rmSync(work, { recursive: true, force: true }));

/** The rules each file breaks: lint rule names, or "plugin: <first words>" for a plugin. */
function rulesBroken(path, code) {
  const dir = mkdtempSync(join(work, "case-"));
  const config = JSON.parse(readFileSync(join(ROOT, "biome.json"), "utf8"));
  // No git in the copy, so no ignore file to read.
  config.vcs = { enabled: false };
  writeFileSync(join(dir, "biome.json"), JSON.stringify(config));
  cpSync(join(ROOT, "biome"), join(dir, "biome"), { recursive: true });
  mkdirSync(join(dir, dirname(path)), { recursive: true });
  writeFileSync(join(dir, path), code);
  const run = spawnSync(BIOME, ["lint", "--reporter=json", "--colors=off", path], {
    cwd: dir,
    encoding: "utf8",
  });
  assert.ok(run.stdout.trim(), `biome printed nothing:\n${run.stderr}`);
  const report = JSON.parse(run.stdout);
  return report.diagnostics
    .filter((d) => d.category === "plugin" || d.category.startsWith("lint/"))
    .map((d) =>
      d.category === "plugin"
        ? `plugin: ${String(d.description ?? d.message)
            .split(" ")
            .slice(0, 3)
            .join(" ")}`
        : d.category.replace(/^lint\/\w+\//, ""),
    )
    .sort();
}

const cases = [
  {
    rule: "plugin: Use c.var.deps.now() here,",
    breaks: ["apps/api/src/routes/v1/x.ts", "export const f = () => new Date();"],
    alsoBreaks: [["apps/api/src/middleware/x.ts", "export const f = () => Date.now();"]],
    allowed: [
      ["apps/api/src/services/x.ts", "export const f = () => new Date();"],
      ["apps/api/src/routes/v1/y.ts", 'export const f = () => new Date("2026-01-01");'],
    ],
  },
  {
    rule: "plugin: Live friend events",
    breaks: ["apps/web/src/components/x.ts", 'export const s = new EventSource("/x");'],
    alsoBreaks: [
      ["apps/web/src/components/y.tsx", "export const Y = () => { useFriendNotifications(); };"],
      ["apps/web/src/lib/z.ts", "export const z = () => watchFriendEvents({});"],
    ],
    allowed: [
      ["apps/web/src/lib/friend-events.ts", 'export const s = new EventSource("/x");'],
      [
        "apps/web/src/components/account-menu.tsx",
        "export const M = () => { useFriendNotifications(); };",
      ],
    ],
  },
  {
    rule: "plugin: Write coding_sessions only",
    breaks: [
      "apps/api/src/services/stats.ts",
      'import { codingSessions } from "../db/schema.js";\nexport const f = (db: { delete: (t: unknown) => unknown }) => db.delete(codingSessions);',
    ],
    alsoBreaks: [
      [
        "apps/api/src/services/badges.ts",
        'import * as schema from "../db/schema.js";\nexport const f = (db: { insert: (t: unknown) => unknown }) => db.insert(schema.codingSessions);',
      ],
    ],
    allowed: [
      [
        "apps/api/src/services/ingest.ts",
        'import { codingSessions } from "../db/schema.js";\nexport const f = (db: { delete: (t: unknown) => unknown }) => db.delete(codingSessions);',
      ],
    ],
  },
  {
    rule: "plugin: Test against real",
    breaks: [
      "apps/api/test/x.test.ts",
      'import { vi } from "vitest";\nvi.mock("../src/db/client.js", () => ({}));',
    ],
    alsoBreaks: [
      ["apps/api/test/a.test.ts", 'import { vi } from "vitest";\nvi.doMock("../src/db");'],
      ["apps/api/test/b.test.ts", 'import { vi } from "vitest";\nvi.mock("pg");'],
    ],
    allowed: [
      ["apps/api/test/y.test.ts", 'import { vi } from "vitest";\nvi.mock("../src/lib/log.js");'],
    ],
  },
  {
    rule: "plugin: Don't wait for",
    breaks: ["apps/web/src/x.test.ts", "export const p = new Promise((r) => setTimeout(r, 50));"],
    alsoBreaks: [
      ["apps/web/src/w.test.ts", "export const p = new Promise((r) => window.setTimeout(r, 50));"],
      [
        "apps/api/test/helpers2.ts",
        "export const wait = () => new Promise((r) => setTimeout(r, 10));",
      ],
    ],
    allowed: [["apps/web/src/y.test.ts", "export const p = new Promise((r) => setTimeout(r, 0));"]],
  },
  {
    rule: "noNonNullAssertion",
    breaks: ["apps/api/src/x.ts", "export const f = (a?: string) => a!.length;"],
    allowed: [["apps/api/src/y.ts", "export const f = (a?: string) => a?.length;"]],
  },
  {
    rule: "noConsole",
    breaks: ["apps/api/src/x.ts", 'console.log("x");'],
    allowed: [
      ["apps/api/src/y.ts", 'console.error("x");'],
      ["apps/api/src/db/migrate.ts", 'console.log("migrations applied");'],
      ["scripts/x.mjs", 'console.log("x");'],
    ],
  },
  {
    rule: "noFocusedTests",
    breaks: ["apps/web/src/x.test.ts", 'import { it } from "vitest";\nit.only("a", () => {});'],
    allowed: [],
  },
  {
    rule: "noSkippedTests",
    breaks: ["apps/web/src/x.test.ts", 'import { it } from "vitest";\nit.skip("a", () => {});'],
    allowed: [],
  },
  {
    rule: "noRestrictedImports",
    breaks: [
      "extensions/vscode/src/tracker.ts",
      'import * as vscode from "vscode";\nexport const v = vscode;',
    ],
    allowed: [
      [
        "extensions/vscode/src/extension.ts",
        'import * as vscode from "vscode";\nexport const v = vscode;',
      ],
      [
        "extensions/vscode/src/editor.ts",
        'import * as vscode from "vscode";\nexport const v = vscode;',
      ],
      [
        "extensions/vscode/src/status.ts",
        'import * as vscode from "vscode";\nexport const v = vscode;',
      ],
    ],
  },
  {
    rule: "noRestrictedImports",
    breaks: ["apps/api/src/app.ts", 'import { cors } from "hono/cors";\nexport const c = cors;'],
    allowed: [["apps/web/src/x.ts", 'import { cors } from "hono/cors";\nexport const c = cors;']],
  },
];

describe("project lint rules", () => {
  it("noRestrictedImports: no node:timers/promises in tests", () => {
    assert.deepEqual(
      rulesBroken(
        "apps/api/test/t.test.ts",
        'import { setTimeout } from "node:timers/promises";\nexport const s = setTimeout;',
      ),
      ["noRestrictedImports"],
    );
  });
  for (const { rule, breaks, alsoBreaks = [], allowed } of cases) {
    for (const [path, code] of [breaks, ...alsoBreaks]) {
      it(`${rule}: fires at ${path}`, () => {
        assert.deepEqual(rulesBroken(path, code), [rule]);
      });
    }
    for (const [path, code] of allowed) {
      it(`${rule}: allowed at ${path}`, () => {
        assert.deepEqual(rulesBroken(path, code), []);
      });
    }
  }
});
