/** Joins class names, skipping empty and false values, so variants read as plain conditions. */
export function cx(...classes: Array<string | false | null | undefined>): string {
  return classes.filter(Boolean).join(" ");
}
