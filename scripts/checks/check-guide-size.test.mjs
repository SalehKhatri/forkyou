import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { sizeProblem } from "./check-guide-size.mjs";

const lines = (n) => "x\n".repeat(n);

describe("sizeProblem", () => {
  it("passes a file at its limit", () => {
    assert.equal(sizeProblem("CLAUDE.md", lines(80)), null);
  });

  it("passes a file at its limit without a final newline", () => {
    assert.equal(sizeProblem("AGENTS.md", lines(80).slice(0, -1)), null);
  });

  it("fails a file one line over, saying where the rule should go", () => {
    assert.equal(
      sizeProblem("AGENTS.md", lines(81)),
      "AGENTS.md has 81 lines (limit 80). Move a rule to a check, a skill or docs: CLAUDE.md → Where a new rule goes.",
    );
  });

  it("ignores a file without a limit", () => {
    assert.equal(sizeProblem("README.md", lines(500)), null);
  });
});
