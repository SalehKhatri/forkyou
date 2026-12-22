import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { agentsNeeded, reviewProblems } from "./reviews-needed.mjs";

describe("agentsNeeded", () => {
  it("needs only ship-check for docs and the README", () => {
    assert.deepEqual(agentsNeeded(["docs/api.md", "README.md"]), ["ship-check"]);
  });
  it("needs the reviewer for anything else, CLAUDE.md and .claude/ included", () => {
    assert.deepEqual(agentsNeeded(["CLAUDE.md"]), ["reviewer", "ship-check"]);
    assert.deepEqual(agentsNeeded([".claude/agents/reviewer.md"]), ["reviewer", "ship-check"]);
  });
  it("needs the design critic for web source, but not for web tests", () => {
    assert.deepEqual(agentsNeeded(["apps/web/src/components/x.tsx"]), [
      "reviewer",
      "design-critic",
      "ship-check",
    ]);
    assert.deepEqual(agentsNeeded(["apps/web/src/components/x.test.tsx"]), [
      "reviewer",
      "ship-check",
    ]);
  });
  it("needs perf-bench for a busy service, and for an index change in the schema", () => {
    assert.deepEqual(agentsNeeded(["apps/api/src/services/leaderboard.ts"]), [
      "reviewer",
      "perf-bench",
      "ship-check",
    ]);
    const indexChange = '+    index("x_idx").on(t.userId),';
    assert.deepEqual(agentsNeeded(["apps/api/src/db/schema.ts"], indexChange), [
      "reviewer",
      "perf-bench",
      "ship-check",
    ]);
  });
  it("doesn't need perf-bench for a quiet service or a schema change without an index", () => {
    assert.deepEqual(agentsNeeded(["apps/api/src/services/friends.ts"]), [
      "reviewer",
      "ship-check",
    ]);
    const column = '+    note: text("note"),\n context index(\n';
    assert.deepEqual(agentsNeeded(["apps/api/src/db/schema.ts"], column), [
      "reviewer",
      "ship-check",
    ]);
  });
});

describe("reviewProblems", () => {
  const body = (lines) => `## What & why\n\nx\n\n## Review\n\n${lines}\n\n## Checklist\n`;
  const all = [
    "- **reviewer:** ready",
    "- **design-critic:** not needed, because nothing people see changed",
    "- **perf-bench:** not needed, because no query changed",
    "- **ship-check:** passed",
  ].join("\n");

  it("passes a section with a line for each agent", () => {
    assert.deepEqual(reviewProblems(body(all), ["reviewer", "ship-check"]), []);
  });
  it("refuses a needed agent marked not needed", () => {
    assert.deepEqual(reviewProblems(body(all), ["reviewer", "design-critic", "ship-check"]), [
      'Review section: design-critic is needed for these paths (CLAUDE.md → Agents), not "not needed".',
    ]);
  });
  it("counts the template's unfilled placeholder as no line, and n/a for a needed one as wrong", () => {
    const template = all.replace("- **reviewer:** ready", "- **reviewer:** <!-- verdict -->");
    assert.deepEqual(reviewProblems(body(template), ["ship-check"]), [
      "Review section: reviewer's line isn't filled in.",
    ]);
    const na = all.replace("- **reviewer:** ready", "- **reviewer:** n/a");
    assert.deepEqual(reviewProblems(body(na), ["reviewer", "ship-check"]), [
      'Review section: reviewer is needed for these paths (CLAUDE.md → Agents), not "not needed".',
    ]);
  });

  it("refuses a missing line, and a missing section", () => {
    const noPerf = all.replace(/^- \*\*perf-bench.*$/m, "");
    assert.deepEqual(reviewProblems(body(noPerf), ["ship-check"]), [
      "Review section: no line for perf-bench.",
    ]);
    assert.deepEqual(reviewProblems("## What & why\n", ["ship-check"]), [
      "The PR description has no ## Review section.",
    ]);
  });
});
