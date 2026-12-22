/**
 * The first section, in page order, in the screen's reading band. When none is (between long
 * sections), the last current one stays marked, so the menu doesn't flicker to nothing.
 */
export function pickActive(
  order: string[],
  visible: ReadonlySet<string>,
  previous: string,
): string {
  return order.find((id) => visible.has(id)) ?? previous;
}
