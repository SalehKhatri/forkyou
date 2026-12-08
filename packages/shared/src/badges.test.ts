import { describe, expect, it } from "vitest";
import { BADGE_IDS, BADGES, isBadgeId } from "./badges.js";

describe("BADGES", () => {
  it("has the twenty badges of ADR 0014", () => {
    expect(BADGE_IDS).toHaveLength(20);
  });

  it("gets harder with every tier", () => {
    const notRising = BADGE_IDS.filter((id) => {
      const tiers = BADGES[id].tiers;
      return tiers.some((t, i) => i > 0 && t <= (tiers[i - 1] ?? 0));
    });
    expect(notRising).toEqual([]);
  });

  it("marks exactly the four moment badges as private by default", () => {
    expect(BADGE_IDS.filter((id) => BADGES[id].moment)).toEqual([
      "night-owl",
      "early-bird",
      "weekend-warrior",
      "marathon",
    ]);
  });

  it("uses ids that are safe as file names", () => {
    expect(BADGE_IDS.filter((id) => !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(id))).toEqual([]);
  });
});

describe("isBadgeId", () => {
  it("accepts catalogue ids only", () => {
    expect(isBadgeId("night-owl")).toBe(true);
    expect(isBadgeId("toString")).toBe(false);
    expect(isBadgeId("Night owl")).toBe(false);
  });
});
