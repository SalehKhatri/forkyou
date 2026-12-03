/**
 * An area of the hero a sticker can sit in, as percentages of the hero's width and height. The
 * sticker's top-left corner lands somewhere in the ranges, which are sized so the sticker stays
 * clear of the headline, the buttons and the board's rows.
 */
export type Zone = {
  id: string;
  kind: "badge" | "chip";
  left: [number, number];
  top: [number, number];
  /** Room for the widest chip. */
  wide?: boolean;
};

export type Placed<T> = T & {
  zone: string;
  left: number;
  top: number;
  rotate: number;
  scale: number;
};

/**
 * The hero's free space, going round it clockwise from the top left: above the headline's short
 * first line, above the board (Ember has its left end), off the board's right edge, below the
 * board in two places, and beside the buttons. Neighbours in this order are neighbours on the
 * page, which is how tilts alternate.
 */
export const ZONES: Zone[] = [
  { id: "above-headline", kind: "badge", left: [26, 34], top: [-4, -1] },
  { id: "above-board", kind: "chip", left: [70, 76], top: [-1, 3], wide: true },
  { id: "board-edge", kind: "badge", left: [99, 101], top: [30, 48] },
  { id: "below-board-right", kind: "chip", left: [80, 83], top: [90, 95] },
  { id: "below-board-left", kind: "chip", left: [53, 56], top: [91, 97], wide: true },
  { id: "beside-buttons", kind: "chip", left: [35, 36], top: [76, 84] },
];

const between = ([lo, hi]: [number, number], r: number) =>
  Math.round((lo + (hi - lo) * r) * 10) / 10;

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
 * Spreads the stickers over the hero's free zones, each in a zone of its kind (wide chips only
 * where they fit), at a random spot within it, a random size, and a tilt of 4° to 12°: never
 * straight, and leaning the other way from its neighbours. With no `random`, every sticker sits
 * mid-zone at its usual size with a fixed alternating tilt: the stable first render.
 */
export function arrangeStickers<T extends { kind: Zone["kind"]; wide?: boolean }>(
  stickers: T[],
  random?: () => number,
): Placed<T>[] {
  const r = random ?? (() => 0.5);
  const free = random ? shuffle(ZONES, random) : [...ZONES];
  const take = (sticker: T): Zone | undefined => {
    const i = free.findIndex((z) => z.kind === sticker.kind && (!sticker.wide || z.wide));
    return i === -1 ? undefined : free.splice(i, 1)[0];
  };
  // Wide stickers choose first, so they're never left with only a zone too small for them.
  const order = [...stickers].sort((a, b) => Number(Boolean(b.wide)) - Number(Boolean(a.wide)));
  const zones = new Map(order.map((sticker) => [sticker, take(sticker)]));

  return stickers.flatMap((sticker) => {
    const zone = zones.get(sticker);
    if (!zone) return [];
    const direction = ZONES.indexOf(zone) % 2 === 0 ? -1 : 1;
    const [minScale, maxScale] = sticker.kind === "badge" ? [0.85, 1.25] : [0.9, 1.12];
    return [
      {
        ...sticker,
        zone: zone.id,
        left: between(zone.left, r()),
        top: between(zone.top, r()),
        rotate: direction * Math.round(4 + r() * 8),
        scale: Math.round((minScale + (maxScale - minScale) * r()) * 100) / 100,
      },
    ];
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
