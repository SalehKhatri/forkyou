/**
 * The badge rules of ADR 0026 that work on a user's active local days, as pure functions so each
 * one is tested on its own. Days are local calendar days (YYYY-MM-DD), ascending and distinct.
 */
import { BADGES, type BadgeId } from "@forkyou/shared";
import { days as ms } from "../lib/time.js";
import { countStreaks } from "./stats.js";

const daysSinceEpoch = (day: string) => Math.round(Date.parse(day) / ms(1));
/** 0 = Monday … 6 = Sunday. */
const weekday = (day: string) => (new Date(day).getUTCDay() + 6) % 7;

export function tiersReached(badge: BadgeId, value: number): number {
  return BADGES[badge].tiers.filter((threshold) => value >= threshold).length;
}

export const longestStreak = (activeDays: string[]): number =>
  countStreaks(activeDays, activeDays.at(-1) ?? "1970-01-01").longest;

/** Calendar weeks, Monday to Sunday, with every one of the seven days active. */
export function perfectWeeks(activeDays: string[]): number {
  const perWeek = new Map<number, number>();
  for (const day of activeDays) {
    const monday = daysSinceEpoch(day) - weekday(day);
    perWeek.set(monday, (perWeek.get(monday) ?? 0) + 1);
  }
  return [...perWeek.values()].filter((n) => n === 7).length;
}

export function fullWeekends(activeDays: string[]): number {
  const active = new Set(activeDays.map(daysSinceEpoch));
  return activeDays.filter((day) => weekday(day) === 5 && active.has(daysSinceEpoch(day) + 1))
    .length;
}

export function hasComeback(activeDays: string[]): boolean {
  let previous: number | undefined;
  let runStart = 0;
  let gapBefore = 0;
  for (const active of activeDays) {
    const day = daysSinceEpoch(active);
    if (previous === undefined || day - previous > 1) {
      runStart = day;
      // The first day ever isn't a comeback: there was nothing to come back from.
      gapBefore = previous === undefined ? 0 : day - previous - 1;
    }
    if (gapBefore >= 30 && day - runStart + 1 >= 7) return true;
    previous = day;
  }
  return false;
}

/** 29 February lands on 1 March. */
function addYears(day: string, years: number): string {
  const [y, m, d] = day.split("-").map(Number) as [number, number, number];
  return new Date(Date.UTC(y + years, m - 1, d)).toISOString().slice(0, 10);
}

/**
 * The finished years since `joined` with enough active days for the badge, numbered from 1; the
 * numbers are the tiers.
 */
export function anniversaryYears(activeDays: string[], joined: string, today: string): number[] {
  const years: number[] = [];
  for (let year = 1; addYears(joined, year) <= today; year++) {
    const from = addYears(joined, year - 1);
    const to = addYears(joined, year);
    const active = activeDays.filter((d) => d >= from && d < to).length;
    if (tiersReached("anniversary", active) > 0) years.push(year);
  }
  return years;
}

/** The year counts from `joined`, not 1 January: the one Anniversary will count next. */
export function activeDaysThisYear(activeDays: string[], joined: string, today: string): number {
  let year = 1;
  while (addYears(joined, year) <= today) year++;
  const from = addYears(joined, year - 1);
  return activeDays.filter((d) => d >= from && d <= today).length;
}
