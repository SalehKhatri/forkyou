/** Ember's moods, one artwork each in public/brand/ (docs/brand.md → Ember, the mascot). */
export type EmberMood = "happy" | "focus" | "party" | "shades" | "sleep" | "sad";

/**
 * One thing Ember says. The text comes from the user's real numbers ("1h 18m to pass tove"),
 * built by the page that shows her; Ember never makes a line up.
 */
export type EmberLine = { mood: EmberMood; text: string };

/** How long Ember "thinks" ("…") before a new line, unless the user prefers reduced motion. */
export const EMBER_THINK_MS = 450;

export function emberSrc(mood: EmberMood): string {
  return `/brand/ember-${mood}.svg`;
}

/** The line after `index`, wrapping round to the first. */
export function nextLineIndex(index: number, count: number): number {
  if (count <= 0) return 0;
  return (index + 1) % count;
}
