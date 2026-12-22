import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { sweepProblems } from "./check-comments-only.mjs";

const doc = (hand, generated) =>
  `# API\n${hand}\n<!-- generated:api-limits start: run \`pnpm docs:gen\`, don't edit by hand -->\n${generated}\n<!-- generated:api-limits end -->\n`;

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

  it("passes a Markdown file changed only inside its generated sections", () => {
    assert.deepEqual(
      sweepProblems([
        {
          path: "docs/api.md",
          before: doc("Hi.", "| a | old |"),
          after: doc("Hi.", "| a | new |"),
        },
      ]),
      [],
    );
  });

  it("names a Markdown file changed outside its generated sections", () => {
    assert.deepEqual(
      sweepProblems([
        { path: "docs/api.md", before: doc("Hi.", "| a |"), after: doc("Hello.", "| a |") },
      ]),
      ["docs/api.md: changes text outside its generated sections."],
    );
  });

  it("names a Markdown file whose markers moved, changed or were added", () => {
    const start = (name, trailer = "run `pnpm docs:gen`, don't edit by hand") =>
      `<!-- generated:${name} start: ${trailer} -->`;
    const end = (name) => `<!-- generated:${name} end -->`;
    const before = `Hand.\n${start("api-limits")}\nold\n${end("api-limits")}\nMore hand.\n`;
    const cases = {
      "edited start marker": before.replace("don't edit by hand", "edit freely"),
      "renamed section": before.replaceAll("api-limits", "api-other"),
      "end marker moved over hand text": `Hand.\n${start("api-limits")}\nold\nMore hand.\n${end("api-limits")}\n`,
      "added section": `${before}${start("new")}\nx\n${end("new")}\n`,
      "deleted end marker": before.replace(end("api-limits"), ""),
    };
    for (const [name, after] of Object.entries(cases)) {
      assert.deepEqual(
        sweepProblems([{ path: "docs/api.md", before, after }]),
        ["docs/api.md: changes text outside its generated sections."],
        name,
      );
    }
  });
});
