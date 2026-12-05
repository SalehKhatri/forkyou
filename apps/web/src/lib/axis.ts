/** A round top for the axis: 0, half, and the smallest of 10, 20, 50 … at or above the busiest day. */
export function axisTop(most: number): number {
  if (most <= 10) return 10;
  const magnitude = 10 ** Math.floor(Math.log10(most));
  return [1, 2, 5, 10].map((m) => m * magnitude).find((m) => m >= most) ?? most;
}
