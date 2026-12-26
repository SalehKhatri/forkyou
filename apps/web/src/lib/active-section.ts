/**
 * The first section, in page order, in the screen's reading band; the last one at the end of the
 * page, which a short last section never reaches. With none in the band, the previous one stays.
 */
export function pickActive(
  order: string[],
  visible: ReadonlySet<string>,
  previous: string,
  { atEnd = false }: { atEnd?: boolean } = {},
): string {
  if (atEnd && order.length > 0) return order[order.length - 1] as string;
  return order.find((id) => visible.has(id)) ?? previous;
}
