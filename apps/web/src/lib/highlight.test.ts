import { describe, expect, it } from "vitest";
import { highlight } from "./highlight";

const kinds = (code: string) =>
  highlight(code)
    .filter((t) => t.text.trim())
    .map((t) => [t.kind, t.text.trim()]);

describe("highlight", () => {
  it("colours a declaration the way VS Code's Dark+ does", () => {
    expect(kinds("export function countStreak(days: string[]) {")).toEqual([
      ["keyword", "export"],
      ["storage", "function"],
      ["function", "countStreak"],
      ["plain", "("],
      ["variable", "days"],
      ["plain", ":"],
      ["type", "string"],
      ["plain", "[]) {"],
    ]);
  });

  it("recognises comments, strings and numbers", () => {
    expect(kinds(`let s = "hi"; // note\nlet n = 42;`)).toEqual([
      ["storage", "let"],
      ["variable", "s"],
      ["plain", "="],
      ["string", '"hi"'],
      ["plain", ";"],
      ["comment", "// note"],
      ["storage", "let"],
      ["variable", "n"],
      ["plain", "="],
      ["number", "42"],
      ["plain", ";"],
    ]);
  });

  it("keeps half-typed strings and leaves nothing out", () => {
    const code = 'const a = "unfinished\nreturn a;';

    expect(
      highlight(code)
        .map((t) => t.text)
        .join(""),
    ).toBe(code);
    expect(highlight(code).find((t) => t.kind === "string")?.text).toBe('"unfinished');
  });

  it("handles empty input", () => {
    expect(highlight("")).toEqual([]);
  });
});
