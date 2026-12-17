import { describe, expect, it } from "vitest";
import { PLACEMENTS, tiltToward } from "./hero-stickers";

// Clockwise round the hero, the order PLACEMENTS documents.
const LOOP = ["kindling", "passed", "owl", "best", "idle", "streak"] as const;
const BADGES = new Set(["kindling", "owl"]);

describe("PLACEMENTS", () => {
  it("places every sticker", () => {
    expect(Object.keys(PLACEMENTS).sort()).toEqual([...LOOP].sort());
  });

  it("never leaves a sticker straight, and tilts it at most 12°", () => {
    for (const id of LOOP) {
      expect(Math.abs(PLACEMENTS[id].rotate)).toBeGreaterThanOrEqual(4);
      expect(Math.abs(PLACEMENTS[id].rotate)).toBeLessThanOrEqual(12);
    }
  });

  it("leans neighbours round the hero in opposite directions", () => {
    LOOP.forEach((id, i) => {
      const next = LOOP[(i + 1) % LOOP.length] ?? LOOP[0];
      expect(Math.sign(PLACEMENTS[id].rotate)).toBe(-Math.sign(PLACEMENTS[next].rotate));
    });
  });

  it("only shows a sticker that hangs past the hero's right edge on windows with room for it", () => {
    for (const id of LOOP) {
      expect(PLACEMENTS[id].wideOnly ?? false).toBe(PLACEMENTS[id].left >= 90);
    }
  });

  it("keeps sizes in range: badges 0.85× to 1.25×, chips 0.9× to 1.12×", () => {
    for (const id of LOOP) {
      const [lo, hi] = BADGES.has(id) ? [0.85, 1.25] : [0.9, 1.12];
      expect(PLACEMENTS[id].scale).toBeGreaterThanOrEqual(lo);
      expect(PLACEMENTS[id].scale).toBeLessThanOrEqual(hi);
    }
  });
});

describe("tiltToward", () => {
  const box = { left: 100, top: 100, width: 200, height: 100 };

  it("doesn't tilt with the pointer in the middle", () => {
    expect(tiltToward(200, 150, box)).toEqual({ rotateX: -0, rotateY: 0 });
  });

  it("leans towards the corner the pointer is over", () => {
    expect(tiltToward(300, 100, box)).toEqual({ rotateX: 18, rotateY: 18 });
    expect(tiltToward(100, 200, box)).toEqual({ rotateX: -18, rotateY: -18 });
  });

  it("never tilts further than the maximum, even past the edge", () => {
    expect(tiltToward(900, -400, box)).toEqual({ rotateX: 18, rotateY: 18 });
  });
});
