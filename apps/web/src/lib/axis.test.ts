import { describe, expect, it } from "vitest";
import { axisTop } from "./axis";

describe("axisTop", () => {
  it("rounds up to 1, 2 or 5 times a power of ten", () => {
    expect([11, 20, 21, 214, 600, 1001].map(axisTop)).toEqual([20, 20, 50, 500, 1000, 2000]);
  });

  it("never goes below 10, so a quiet month still has a scale", () => {
    expect([0, 3, 10].map(axisTop)).toEqual([10, 10, 10]);
  });
});
