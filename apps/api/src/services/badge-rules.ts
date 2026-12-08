/**
 * The badge rules of ADR 0014 that work on a user's active local days, as pure functions so each
 * one is tested on its own. Days are local calendar days (YYYY-MM-DD), ascending and distinct.
 */
import { BADGES, type BadgeId } from "@forkyou/shared";
import { days as ms } from "../lib/time.js";
import { countStreaks } from "./stats.js";

/** Days since the epoch, so neighbouring days differ by exactly 1. */
const dayNumber = (day: string) => Math.round(Date.parse(day) / ms(1));
/** 0 = Monday … 6 = Sunday. */
const weekday = (day: string) => (new Date(day).getUTCDay() + 6) % 7;

/** How many of a badge's tiers `value` reaches: 0 for none. */
export function tiersReached(badge: BadgeId, value: number): number {
  return BADGES[badge].tiers.filter((threshold) => value >= threshold).length;
}

/** The longest run of consecutive active days, over all time. */
export const longestStreak = (activeDays: string[]): number =>
  countStreaks(activeDays, activeDays.at(-1) ?? "1970-01-01").longest;

/** Calendar weeks, Monday to Sunday, with every one of the seven days active. */
export function perfectWeeks(activeDays: string[]): number {
  const perWeek = new Map<number, number>();
  for (const day of activeDays) {
    const monday = dayNumber(day) - weekday(day);
    perWeek.set(monday, (perWeek.get(monday) ?? 0) + 1);
  }
  return [...perWeek.values()].filter((n) => n === 7).length;
}

/** Weekends with time coded on both the Saturday and the Sunday. */
export function fullWeekends(activeDays: string[]): number {
  const active = new Set(activeDays.map(dayNumber));
  return activeDays.filter((day) => weekday(day) === 5 && active.has(dayNumber(day) + 1)).length;
}

/** Comeback: a run of 7 or more days that starts after 30 or more days without coding. */
export function hasComeback(activeDays: string[]): boolean {
  let previous: number | undefined;
  let runStart = 0;
  let gapBefore = 0;
  for (const active of activeDays) {
    const day = dayNumber(active);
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

/** `day` moved by whole calendar years (29 February lands on 1 March). */
function addYears(day: string, years: number): string {
  const [y, m, d] = day.split("-").map(Number) as [number, number, number];
  return new Date(Date.UTC(y + years, m - 1, d)).toISOString().slice(0, 10);
}

/**
 * Anniversary: the years on ForkYou, counted from the day you joined, that are over and had at
 * least 100 active days. Returns their numbers (1 for the first year), which are the tiers.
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

/** Active days so far in the current year on ForkYou, the one Anniversary will count next. */
export function activeDaysThisYear(activeDays: string[], joined: string, today: string): number {
  let year = 1;
  while (addYears(joined, year) <= today) year++;
  const from = addYears(joined, year - 1);
  return activeDays.filter((d) => d >= from && d <= today).length;
}
