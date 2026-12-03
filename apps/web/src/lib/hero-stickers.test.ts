import { describe, expect, it } from "vitest";
import { arrangeStickers, SPOTS, tiltToward } from "./hero-stickers";

const STICKERS = [
  { id: "kindling", kind: "badge" as const },
  { id: "owl", kind: "badge" as const },
  { id: "passed", kind: "chip" as const },
  { id: "streak", kind: "chip" as const },
  { id: "best", kind: "chip" as const },
  { id: "idle", kind: "chip" as const, wide: true },
];

/** A repeatable stand-in for Math.random. */
function seeded(seed: number) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

describe("arrangeStickers", () => {
  it("places the stickers untilted for the first render, the wide one where it fits", () => {
    const placed = arrangeStickers(STICKERS);

    expect(placed.map((p) => [p.id, p.spot])).toEqual([
      ["kindling", SPOTS.badge[0]],
      ["owl", SPOTS.badge[1]],
      ["passed", SPOTS.chip[0]],
      ["streak", SPOTS.chip[1]],
      ["best", SPOTS.chip[3]],
      ["idle", SPOTS.chip[2]],
    ]);
    expect(placed.every((p) => p.rotate === 0 && p.dx === 0 && p.dy === 0)).toBe(true);
  });

  it("always puts the wide chip below the board, where there's room", () => {
    for (const seed of [1, 7, 42, 1234, 99999, 5, 11, 300]) {
      const idle = arrangeStickers(STICKERS, seeded(seed)).find((p) => p.id === "idle");

      expect(idle?.spot.wide).toBe(true);
    }
  });

  it("only ever puts a sticker in a spot of its own kind, and never two in one spot", () => {
    for (const seed of [1, 7, 42, 1234, 99999]) {
      const placed = arrangeStickers(STICKERS, seeded(seed));
      const chips = placed.filter((p) => p.kind === "chip").map((p) => p.spot);
      const badges = placed.filter((p) => p.kind === "badge").map((p) => p.spot);

      expect(chips.every((s) => SPOTS.chip.includes(s))).toBe(true);
      expect(badges.every((s) => SPOTS.badge.includes(s))).toBe(true);
      expect(new Set(chips).size).toBe(4);
      expect(new Set(badges).size).toBe(2);
    }
  });

  it("keeps the tilt within 10°, and nudges chips at most 8px and badges at most 12px", () => {
    const placed = arrangeStickers(STICKERS, seeded(3));

    for (const p of placed) {
      const nudge = p.kind === "chip" ? 8 : 12;
      expect(Math.abs(p.rotate)).toBeLessThanOrEqual(10);
      expect(Math.abs(p.dx)).toBeLessThanOrEqual(nudge);
      expect(Math.abs(p.dy)).toBeLessThanOrEqual(nudge);
    }
  });

  it("arranges them differently on different visits", () => {
    const a = arrangeStickers(STICKERS, seeded(1)).map((p) => p.spot);
    const b = arrangeStickers(STICKERS, seeded(2)).map((p) => p.spot);

    expect(a).not.toEqual(b);
  });

  it("leaves out stickers there's no spot for", () => {
    const extra = [...STICKERS, { id: "spare", kind: "chip" as const }];

    expect(arrangeStickers(extra)).toHaveLength(6);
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
