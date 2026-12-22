import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { sweepProblems } from "./check-comments-only.mjs";

describe("sweepProblems", () => {
  it("passes files whose only change is to comments", () => {
    assert.deepEqual(
      sweepProblems([
        { path: "a.ts", before: "// why\nconst x = 1;\n", after: "const x = 1;\n" },
        {
          path: "b.tsx",
          before: "const B = () => <p>{/* x */}hi</p>;",
          after: "const B = () => <p>hi</p>;",
        },
      ]),
      [],
    );
  });

  it("names each file that changes code, is added or deleted, or isn't code", () => {
    assert.deepEqual(
      sweepProblems([
        { path: "a.ts", before: "// why\nconst x = 1;\n", after: "const x = 2;\n" },
        { path: "new.ts", before: null, after: "export {};\n" },
        { path: "old.ts", before: "export {};\n", after: null },
        { path: "globals.css", before: "/* a */\n", after: "/* b */\n" },
      ]),
      [
        "a.ts: changes code, not only comments. Put that in its own PR.",
        "new.ts: added. A sweep only edits files.",
        "old.ts: deleted. A sweep only edits files.",
        "globals.css: not TypeScript or JavaScript, so its comments can't be checked.",
      ],
    );
  });
});
