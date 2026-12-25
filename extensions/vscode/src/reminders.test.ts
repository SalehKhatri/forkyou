import { describe, expect, it } from "vitest";
import { dueForReminder, lossWarning, REMIND_EVERY_MS } from "./reminders.js";

// Local noon, so each day below is that calendar day in whatever time zone the tests run in.
const NOW = new Date(2026, 11, 24, 12).getTime();
const DAY = 24 * 60 * 60_000;

describe("dueForReminder", () => {
  it("reminds the first time, then at most once every 4 hours", () => {
    expect(dueForReminder(NOW, undefined)).toBe(true);
    expect(dueForReminder(NOW, NOW - REMIND_EVERY_MS + 1)).toBe(false);
    expect(dueForReminder(NOW, NOW - REMIND_EVERY_MS)).toBe(true);
    expect(REMIND_EVERY_MS).toBe(4 * 60 * 60_000);
  });
});

describe("lossWarning", () => {
  it("says nothing while every waiting session is under 5 days old, or none waits", () => {
    expect(lossWarning(undefined, NOW)).toBeNull();
    expect(lossWarning(NOW - 5 * DAY + 1, NOW)).toBeNull();
  });

  it("says which day's time will be lost, and in how many days, from day 5", () => {
    expect(lossWarning(new Date(2026, 11, 19, 12).getTime(), NOW)).toBe(
      "Time from 19 Dec will be lost within 2 days.",
    );
  });

  it("never says more time is left than there is, at the boundaries", () => {
    // 1 ms over a day left still reads "within 2 days"; exactly a day left reads "within a day".
    expect(lossWarning(NOW - 6 * DAY + 1, NOW)).toMatch(/within 2 days\.$/);
    expect(lossWarning(NOW - 6 * DAY, NOW)).toMatch(/within a day\.$/);
  });

  it("says within a day once less than a day is left", () => {
    expect(lossWarning(new Date(2026, 11, 17, 14).getTime(), NOW)).toBe(
      "Time from 17 Dec will be lost within a day.",
    );
  });
});
