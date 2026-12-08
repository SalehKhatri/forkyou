import { describe, expect, it } from "vitest";
import { BADGES } from "./badges.js";
import {
  isMomentUnlock,
  meets,
  ROW_STYLE_IDS,
  ROW_STYLES,
  TITLE_IDS,
  TITLES,
} from "./row-styles.js";

describe("ROW_STYLES and TITLES", () => {
  it("has the six styles and seventeen titles of ADR 0015", () => {
    expect(ROW_STYLE_IDS).toEqual(["plain", "neon", "ember", "night", "pixel", "gold"]);
    expect(TITLE_IDS).toHaveLength(17);
  });

  it("unlocks everything but Plain with a tier the badge really has", () => {
    const unlocks = [
      ...Object.values(ROW_STYLES).map((s) => s.unlock),
      ...Object.values(TITLES).map((t) => t.unlock),
    ].filter((u) => u !== null);
    const impossible = unlocks.filter(
      (u) => u.tier > BADGES[u.badge].tiers.length && u.badge !== "anniversary",
    );
    expect(impossible).toEqual([]);
    expect(ROW_STYLES.plain.unlock).toBeNull();
  });

  it("marks what comes from moment badges", () => {
    expect(isMomentUnlock(ROW_STYLES.night.unlock)).toBe(true);
    expect(isMomentUnlock(TITLES.marathoner.unlock)).toBe(true);
    expect(isMomentUnlock(ROW_STYLES.gold.unlock)).toBe(false);
    expect(isMomentUnlock(null)).toBe(false);
  });
});

describe("meets", () => {
  it("needs the badge at the tier asked for", () => {
    expect(meets(TITLES["top-10-regular"].unlock, { "top-10": 1 })).toBe(false);
    expect(meets(TITLES["top-10-regular"].unlock, { "top-10": 2 })).toBe(true);
    expect(meets(null, {})).toBe(true);
  });
});
