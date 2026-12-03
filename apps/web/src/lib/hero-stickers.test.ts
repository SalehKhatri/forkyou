import { describe, expect, it } from "vitest";
import { arrangeStickers, tiltToward, ZONES } from "./hero-stickers";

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

const SEEDS = [1, 2, 3, 7, 42, 99, 1234, 99999];
const zoneOf = (id: string) => ZONES.find((z) => z.id === id);

describe("arrangeStickers", () => {
  it("uses every zone once, and only zones of each sticker's kind", () => {
    for (const seed of SEEDS) {
      const placed = arrangeStickers(STICKERS, seeded(seed));

      expect(new Set(placed.map((p) => p.zone)).size).toBe(6);
      expect(placed.every((p) => zoneOf(p.zone)?.kind === p.kind)).toBe(true);
    }
  });

  it("puts the wide chip only where it fits", () => {
    for (const seed of SEEDS) {
      const idle = arrangeStickers(STICKERS, seeded(seed)).find((p) => p.id === "idle");

      expect(zoneOf(idle?.zone ?? "")?.wide).toBe(true);
    }
  });

  it("keeps each sticker inside its zone", () => {
    for (const seed of SEEDS) {
      for (const p of arrangeStickers(STICKERS, seeded(seed))) {
        const zone = zoneOf(p.zone);
        expect(p.left).toBeGreaterThanOrEqual(zone?.left[0] ?? Number.NaN);
        expect(p.left).toBeLessThanOrEqual(zone?.left[1] ?? Number.NaN);
        expect(p.top).toBeGreaterThanOrEqual(zone?.top[0] ?? Number.NaN);
        expect(p.top).toBeLessThanOrEqual(zone?.top[1] ?? Number.NaN);
      }
    }
  });

  it("never leaves a sticker straight, and tilts it 4° to 12°", () => {
    for (const seed of SEEDS) {
      for (const p of arrangeStickers(STICKERS, seeded(seed))) {
        expect(Math.abs(p.rotate)).toBeGreaterThanOrEqual(4);
        expect(Math.abs(p.rotate)).toBeLessThanOrEqual(12);
      }
    }
  });

  it("leans neighbouring stickers in opposite directions", () => {
    for (const seed of SEEDS) {
      const placed = arrangeStickers(STICKERS, seeded(seed));
      const byZone = ZONES.map((z) => placed.find((p) => p.zone === z.id));

      byZone.forEach((p, i) => {
        const next = byZone[(i + 1) % byZone.length];
        expect(Math.sign(p?.rotate ?? 0)).toBe(-Math.sign(next?.rotate ?? 0));
      });
    }
  });

  it("varies sizes: badges 0.85× to 1.25×, chips 0.9× to 1.12×", () => {
    for (const seed of SEEDS) {
      for (const p of arrangeStickers(STICKERS, seeded(seed))) {
        const [lo, hi] = p.kind === "badge" ? [0.85, 1.25] : [0.9, 1.12];
        expect(p.scale).toBeGreaterThanOrEqual(lo);
        expect(p.scale).toBeLessThanOrEqual(hi);
      }
    }
  });

  it("arranges them differently on different visits", () => {
    const a = arrangeStickers(STICKERS, seeded(1)).map((p) => [p.zone, p.left, p.top]);
    const b = arrangeStickers(STICKERS, seeded(2)).map((p) => [p.zone, p.left, p.top]);

    expect(a).not.toEqual(b);
  });

  it("gives a stable arrangement for the first render", () => {
    expect(arrangeStickers(STICKERS)).toEqual(arrangeStickers(STICKERS));
    expect(arrangeStickers(STICKERS).find((p) => p.id === "kindling")?.zone).toBe("above-headline");
  });

  it("leaves out stickers there's no zone for", () => {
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
