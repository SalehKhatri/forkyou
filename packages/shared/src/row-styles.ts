/**
 * What you can do with your leaderboard row (ADR 0015): a style, a title and up to three pinned
 * badges, each unlocked by a badge, so the API checks exactly what the web offers. Ids are stored
 * on `users`: never rename one. A new style or title is a change here, as long as a badge unlocks it.
 */
import { BADGES, type BadgeId, isBadgeId } from "./badges.js";

/** A badge, at least at this tier. */
export type Unlock = { badge: BadgeId; tier: number };

export const ROW_STYLES = {
  plain: { name: "Plain", unlock: null },
  neon: { name: "Neon", unlock: { badge: "seedling", tier: 1 } },
  ember: { name: "Ember", unlock: { badge: "kindling", tier: 1 } },
  night: { name: "Night", unlock: { badge: "night-owl", tier: 1 } },
  pixel: { name: "Pixel", unlock: { badge: "deep-roots", tier: 1 } },
  gold: { name: "Gold", unlock: { badge: "top-10", tier: 1 } },
} as const satisfies Record<string, { name: string; unlock: Unlock | null }>;

export type RowStyle = keyof typeof ROW_STYLES;
export const ROW_STYLE_IDS = Object.keys(ROW_STYLES) as RowStyle[];
export const isRowStyle = (id: string): id is RowStyle => Object.hasOwn(ROW_STYLES, id);

const title = (label: string, badge: BadgeId, tier = 1) => ({ label, unlock: { badge, tier } });

export const TITLES = {
  "first-hour-club": title("First-hour club", "seedling"),
  "streak-keeper": title("Streak keeper", "kindling"),
  unbroken: title("Unbroken", "centurion"),
  "year-rounder": title("Year-rounder", "eternal"),
  "hundred-hour-club": title("Hundred-hour club", "deep-roots"),
  evergreen: title("Evergreen", "evergreen"),
  "top-10-regular": title("Top-10 regular", "top-10", 2),
  "podium-finisher": title("Podium finisher", "podium"),
  champion: title("Champion", "champion"),
  "night-owl": title("Night owl", "night-owl"),
  "early-bird": title("Early bird", "early-bird"),
  "weekend-warrior": title("Weekend warrior", "weekend-warrior"),
  marathoner: title("Marathoner", "marathon"),
  polyglot: title("Polyglot", "polyglot"),
  "seven-day-week": title("Seven-day week", "perfect-week"),
  "comeback-kid": title("Comeback kid", "comeback"),
  veteran: title("Veteran", "anniversary"),
} as const satisfies Record<string, { label: string; unlock: Unlock }>;

export type TitleId = keyof typeof TITLES;
export const TITLE_IDS = Object.keys(TITLES) as TitleId[];
export const isTitle = (id: string): id is TitleId => Object.hasOwn(TITLES, id);

/** At most this many badges are pinned next to your name. */
export const MAX_PINNED_BADGES = 3;

/** Whether an unlock comes from a moment badge, so it shows only while you show those (ADR 0014). */
export const isMomentUnlock = (unlock: Unlock | null): boolean =>
  unlock !== null && BADGES[unlock.badge].moment;

/** Whether the tiers you've earned (best tier per badge) meet an unlock. */
export const meets = (unlock: Unlock | null, earned: Partial<Record<BadgeId, number>>): boolean =>
  unlock === null || (earned[unlock.badge] ?? 0) >= unlock.tier;

/** A row as others see it on the board (ADR 0015). */
export type PublicRow = {
  style: RowStyle;
  title: TitleId | null;
  badges: { badge: BadgeId; tier: number }[];
};

/** A row as stored on `users`; ids the catalogues no longer know are ignored. */
export type StoredRow = { rowStyle: string; title: string | null; pinnedBadges: string[] };

const styleOf = (id: string): RowStyle => (isRowStyle(id) ? id : "plain");
const titleOf = (id: string | null): TitleId | null => (id !== null && isTitle(id) ? id : null);

/**
 * What others see of a row. Anything that comes from a moment badge is left out while the user
 * doesn't show those (ADR 0014): the style falls back to Plain, the title to none, and moment pins
 * are dropped. Their choice is kept, so it comes back when they show them again. Pins show the
 * user's best tier; a pin with no tier earned is dropped. The API uses it for the board, and the
 * web for the live preview, so both show the same row.
 */
export function publicRow(
  row: StoredRow,
  showMomentBadges: boolean,
  tiers: ReadonlyMap<BadgeId, number>,
): PublicRow {
  const visible = (unlock: Unlock | null) => showMomentBadges || !isMomentUnlock(unlock);
  const style = styleOf(row.rowStyle);
  const title = titleOf(row.title);
  return {
    style: visible(ROW_STYLES[style].unlock) ? style : "plain",
    title: title && visible(TITLES[title].unlock) ? title : null,
    badges: row.pinnedBadges.filter(isBadgeId).flatMap((badge) => {
      const tier = tiers.get(badge) ?? 0;
      return tier > 0 && (showMomentBadges || !BADGES[badge].moment) ? [{ badge, tier }] : [];
    }),
  };
}
