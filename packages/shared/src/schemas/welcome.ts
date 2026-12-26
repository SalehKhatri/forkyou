import { z } from "zod";

// Display names and the welcome step (ADR 0032).

/** The longest display name, in characters. */
export const DISPLAY_NAME_MAX = 40;

/**
 * A display name: plain text other people see beside your username. Letters, marks,
 * numbers, punctuation and single spaces only, so nothing invisible can reorder or hide text, and
 * nothing that reads as a link.
 */
export const displayNameSchema = z
  .string()
  .transform((s) => s.replace(/\s+/g, " ").trim())
  .refine((s) => s.length > 0, "Type a name, or clear it")
  .refine((s) => [...s].length <= DISPLAY_NAME_MAX, `At most ${DISPLAY_NAME_MAX} characters`)
  .refine(
    (s) =>
      /^[\p{L}\p{N}][\p{L}\p{M}\p{N}\p{P} ]*$/u.test(s) &&
      // Some letters draw nothing (Hangul fillers), and long runs of marks stack into tall glyphs
      // that spill over the rows around them.
      !/\p{Default_Ignorable_Code_Point}|\p{M}{5,}/u.test(s),
    "Start with a letter or number, then use letters, numbers and punctuation only",
  )
  // Normalised first, so look-alike forms such as fullwidth letters can't slip a link past.
  .refine((s) => !/:\/\/|www\./i.test(s.normalize("NFKC")), "A name can't be a link");

/** Where someone heard about ForkYou: presets only, counted anonymously. */
export const HEARD_FROM = [
  "friend",
  "github",
  "x",
  "reddit",
  "hacker_news",
  "youtube",
  "newsletter",
  "other",
] as const;
export type HeardFrom = (typeof HEARD_FROM)[number];

/**
 * The welcome step asks where you heard only this long after the account was made, so it counts
 * new accounts and not existing ones seeing the step once.
 */
export const HEARD_FROM_WINDOW_MS = 24 * 60 * 60 * 1000;

/**
 * `POST /v1/me/welcome`: marks the welcome step done, saved or skipped. `heardFrom` adds one to an
 * anonymous monthly count, never stored with your account.
 */
export const welcomeSchema = z.object({ heardFrom: z.enum(HEARD_FROM).optional() });
export type Welcome = z.infer<typeof welcomeSchema>;
