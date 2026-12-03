/**
 * Which section an in-page menu should mark as current: the first one, in page order, that's in
 * the reading band of the screen. When none is (between two long sections), the last one that
 * was current stays marked, so the menu doesn't flicker to nothing.
 */
export function pickActive(
  order: string[],
  visible: ReadonlySet<string>,
  previous: string,
): string {
  return order.find((id) => visible.has(id)) ?? previous;
}
