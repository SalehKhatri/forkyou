/**
 * Where a hero sticker sits: percentages of the hero's width and height, a tilt and a size.
 * `wideOnly` marks a sticker that hangs past the hero's right edge: it shows only on windows with
 * room beside the hero for it (1344 px and up), so it's never cut off at the window's edge.
 */
export type Placement = {
  left: number;
  top: number;
  rotate: number;
  scale: number;
  wideOnly?: true;
};

export type StickerId = "kindling" | "passed" | "owl" | "best" | "idle" | "streak";

/**
 * Where each hero sticker sits, the same for everyone. The order goes round the hero clockwise
 * from the top left: above the headline's short first line, above the board (Ember has its left
 * end), off the board's right edge, below the board twice, and beside the buttons. Each spot
 * keeps clear of the headline, the buttons and the board's numbers, at the sticker's size and
 * tilt. Tilts are never straight and alternate round the loop, so neighbours lean opposite ways.
 */
export const PLACEMENTS: Record<StickerId, Placement> = {
  kindling: { left: 29, top: -3, rotate: -8, scale: 1.15 },
  passed: { left: 73, top: 1, rotate: 6, scale: 1 },
  owl: { left: 100, top: 36, rotate: -9, scale: 0.95, wideOnly: true },
  best: { left: 81, top: 93, rotate: 7, scale: 1.05 },
  idle: { left: 54.5, top: 94, rotate: -5, scale: 0.95 },
  streak: { left: 35.5, top: 80, rotate: 10, scale: 1.08 },
};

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
