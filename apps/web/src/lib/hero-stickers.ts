/** Where a sticker sits, relative to the board preview. CSS lengths. */
export type Spot = { top?: string; right?: string; bottom?: string; left?: string; wide?: boolean };

export type Placed<T> = T & { spot: Spot; rotate: number; dx: number; dy: number };

/**
 * Spots around the board preview that never cover a number, even with the nudge. Chips sit in
 * the bands above and below the board. Ember has the top-left corner, so the band above fits
 * only two short chips (`wide: false`); a wide one always goes below. Badges sit off the right edge, overlapping only the
 * board's padding; the left side is too close to the headline. There are as many chip spots as
 * chips, and more badge spots than badges, so badges move too.
 */
export const SPOTS: Record<"chip" | "badge", Spot[]> = {
  chip: [
    { top: "-60px", left: "140px", wide: false },
    { top: "-54px", right: "8px", wide: false },
    { bottom: "-58px", left: "8px", wide: true },
    { bottom: "-62px", right: "12px", wide: true },
  ],
  badge: [
    { top: "2%", right: "-84px" },
    { top: "38%", right: "-76px" },
    { bottom: "0%", right: "-80px" },
  ],
};

/** Fisher-Yates with an injected random source, so tests can make it predictable. */
function shuffle<T>(items: T[], random: () => number): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j] as T, out[i] as T];
  }
  return out;
}

/**
 * Gives each sticker a spot of its kind (wide chips only where there's room), a tilt of up to
 * 10° either way and a nudge (up to 8px for chips, which have neighbours, and 12px for badges),
 * so the hero looks hand-placed and different on every visit. With no `random`, stickers get the spots in order with no tilt or nudge: the stable
 * first render.
 */
export function arrangeStickers<T extends { kind: keyof typeof SPOTS; wide?: boolean }>(
  stickers: T[],
  random?: () => number,
): Placed<T>[] {
  const free = {
    chip: random ? shuffle(SPOTS.chip, random) : [...SPOTS.chip],
    badge: random ? shuffle(SPOTS.badge, random) : [...SPOTS.badge],
  };
  const spread = (max: number) => (random ? Math.round((random() * 2 - 1) * max) : 0);
  const take = (sticker: T): Spot | undefined => {
    const pool = free[sticker.kind];
    const i = pool.findIndex((spot) => !sticker.wide || spot.wide !== false);
    return i === -1 ? undefined : pool.splice(i, 1)[0];
  };
  // Wide stickers choose first, so they're never left with only a spot too small for them.
  const order = [...stickers].sort((a, b) => Number(Boolean(b.wide)) - Number(Boolean(a.wide)));
  const spots = new Map(order.map((sticker) => [sticker, take(sticker)]));
  return stickers.flatMap((sticker) => {
    const spot = spots.get(sticker);
    if (!spot) return [];
    const nudge = sticker.kind === "chip" ? 8 : 12;
    return [{ ...sticker, spot, rotate: spread(10), dx: spread(nudge), dy: spread(nudge) }];
  });
}

/** How far to tilt a sticker towards the pointer, in degrees, from its position over it. */
export function tiltToward(
  pointerX: number,
  pointerY: number,
  box: { left: number; top: number; width: number; height: number },
  maxDeg = 18,
): { rotateX: number; rotateY: number } {
  const x = (pointerX - box.left) / box.width - 0.5;
  const y = (pointerY - box.top) / box.height - 0.5;
  const clamp = (v: number) => Math.max(-0.5, Math.min(0.5, v));
  return {
    rotateX: Math.round(-clamp(y) * 2 * maxDeg),
    rotateY: Math.round(clamp(x) * 2 * maxDeg),
  };
}
