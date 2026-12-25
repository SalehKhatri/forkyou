import { LIMITS } from "@forkyou/shared";

const DAY_MS = 24 * 60 * 60_000;

/** How often a rejected key is brought up again: a window can stay open for days. */
export const REMIND_EVERY_MS = 4 * 60 * 60_000;

/** Warn this many days before waiting sessions pass the server's age limit and are dropped. */
const WARN_AFTER_DAYS = LIMITS.maxSessionAgeDays - 2;

export function dueForReminder(now: number, lastShown: number | undefined): boolean {
  return lastShown === undefined || now - lastShown >= REMIND_EVERY_MS;
}

/** Null until the oldest waiting session is old enough to be worth a warning. */
export function lossWarning(oldestStartedAt: number | undefined, now: number): string | null {
  if (oldestStartedAt === undefined) return null;
  const age = (now - oldestStartedAt) / DAY_MS;
  if (age < WARN_AFTER_DAYS) return null;
  const left = Math.ceil(LIMITS.maxSessionAgeDays - age);
  // In the user's own time zone: that's the day they coded.
  const day = new Date(oldestStartedAt).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
  });
  // "Within": rounding up, it never promises more time than is left.
  return `Time from ${day} will be lost ${left <= 1 ? "within a day" : `within ${left} days`}.`;
}
