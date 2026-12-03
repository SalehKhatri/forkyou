import { describe, expect, it } from "vitest";
import { emberSrc, nextLineIndex } from "./ember";

describe("nextLineIndex", () => {
  it("moves to the next line", () => {
    expect(nextLineIndex(0, 3)).toBe(1);
    expect(nextLineIndex(1, 3)).toBe(2);
  });

  it("wraps from the last line back to the first", () => {
    expect(nextLineIndex(2, 3)).toBe(0);
  });

  it("stays on the only line", () => {
    expect(nextLineIndex(0, 1)).toBe(0);
  });

  it("returns 0 when there are no lines", () => {
    expect(nextLineIndex(4, 0)).toBe(0);
  });
});

describe("emberSrc", () => {
  it("points at the mood's artwork in public/brand", () => {
    expect(emberSrc("shades")).toBe("/brand/ember-shades.svg");
  });
});
