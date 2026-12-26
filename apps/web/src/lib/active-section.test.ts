import { describe, expect, it } from "vitest";
import { pickActive } from "./active-section";

const ORDER = ["account", "editor", "privacy", "data"];

describe("pickActive", () => {
  it("marks the first visible section in page order", () => {
    expect(pickActive(ORDER, new Set(["privacy", "editor"]), "account")).toBe("editor");
  });

  it("keeps the previous section when none is in view", () => {
    expect(pickActive(ORDER, new Set(), "privacy")).toBe("privacy");
  });

  it("marks the last section at the end of the page, where a short one never reaches the band", () => {
    expect(pickActive(ORDER, new Set(["privacy"]), "privacy", { atEnd: true })).toBe("data");
  });

  it("ignores ids that aren't in the menu", () => {
    expect(pickActive(ORDER, new Set(["somewhere-else"]), "account")).toBe("account");
  });
});
