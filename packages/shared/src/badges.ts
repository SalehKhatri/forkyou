/**
 * The badge catalogue (ADR 0014): every badge, its family and the thresholds of its tiers, so the
 * API awards exactly what the web shows. An id is also the artwork's file name
 * (`apps/web/public/brand/badge-<id>.svg`). Ids are stored in `user_badges`: never rename one.
 */

export const BADGE_FAMILIES = ["streaks", "hours", "rank", "moments", "milestones"] as const;
export type BadgeFamily = (typeof BADGE_FAMILIES)[number];

export type BadgeDefinition = {
  family: BadgeFamily;
  name: string;
  /**
   * What earns each tier, lowest first, counted in `unit`. A badge with one tier has one entry.
   * Anniversary's single threshold is per year: its tier is the year number, so it keeps growing.
   */
  tiers: readonly number[];
  unit: string;
  /** Says when and how long you code, so it's private unless you choose to show it. */
  moment: boolean;
};

const badge = (
  family: BadgeFamily,
  name: string,
  tiers: readonly number[],
  unit: string,
): BadgeDefinition => ({ family, name, tiers, unit, moment: family === "moments" });

export const BADGES = {
  spark: badge("streaks", "Spark", [3], "days in a row"),
  kindling: badge("streaks", "Kindling", [7], "days in a row"),
  bonfire: badge("streaks", "Bonfire", [30], "days in a row"),
  centurion: badge("streaks", "Centurion", [100], "days in a row"),
  eternal: badge("streaks", "Eternal", [365], "days in a row"),
  seedling: badge("hours", "Seedling", [1], "hours"),
  "branching-out": badge("hours", "Branching out", [10], "hours"),
  "deep-roots": badge("hours", "Deep roots", [100], "hours"),
  evergreen: badge("hours", "Evergreen", [1000], "hours"),
  "top-10": badge("rank", "Top 10", [1, 10, 50], "weeks in the top 10"),
  podium: badge("rank", "Podium", [1], "weeks in the top 3"),
  champion: badge("rank", "Champion", [1], "weeks at #1"),
  "night-owl": badge("moments", "Night owl", [5, 25, 100], "nights"),
  "early-bird": badge("moments", "Early bird", [5, 25, 100], "mornings"),
  "weekend-warrior": badge("moments", "Weekend warrior", [10], "weekends"),
  marathon: badge("moments", "Marathon", [6, 9, 12], "hours in one day"),
  polyglot: badge("milestones", "Polyglot", [5, 8, 12], "languages in one week"),
  "perfect-week": badge("milestones", "Perfect week", [1, 10, 52], "perfect weeks"),
  comeback: badge("milestones", "Comeback", [1], "comebacks"),
  anniversary: badge("milestones", "Anniversary", [100], "active days in the year"),
} as const satisfies Record<string, BadgeDefinition>;

export type BadgeId = keyof typeof BADGES;
export const BADGE_IDS = Object.keys(BADGES) as BadgeId[];

export const isBadgeId = (id: string): id is BadgeId => Object.hasOwn(BADGES, id);
