import { describe, expect, it } from "vitest";
import {
  formatAgo,
  formatDate,
  formatDuration,
  formatHours,
  formatMonthYear,
  percent,
} from "./format";

describe("formatDuration", () => {
  it.each([
    [0, "0m"],
    [59, "0m"],
    [60, "1m"],
    [3720, "1h 2m"],
    [90_000, "25h 0m"],
    [-5, "0m"],
  ])("%i -> %s", (input, expected) => {
    expect(formatDuration(input)).toBe(expected);
  });
});

describe("percent", () => {
  it("handles a zero total", () => {
    expect(percent(5, 0)).toBe(0);
    expect(percent(1, 3)).toBe(33);
  });
});

describe("formatDate", () => {
  it("writes the day, short month and year, in UTC", () => {
    expect(formatDate("2026-03-12T09:30:00Z")).toBe("12 Mar 2026");
    expect(formatDate("2026-03-12T23:59:00Z")).toBe("12 Mar 2026");
  });
});

describe("formatMonthYear", () => {
  it("writes the full month and year", () => {
    expect(formatMonthYear("2026-03-01T00:00:00Z")).toBe("March 2026");
  });
});

describe("formatAgo", () => {
  const now = new Date("2026-12-03T12:00:00Z");

  it.each([
    ["2026-12-03T11:59:31Z", "just now"],
    ["2026-12-03T11:59:00Z", "1 minute ago"],
    ["2026-12-03T11:56:00Z", "4 minutes ago"],
    ["2026-12-03T11:00:00Z", "1 hour ago"],
    ["2026-12-03T09:00:00Z", "3 hours ago"],
    ["2026-12-02T11:00:00Z", "yesterday"],
    ["2026-11-27T12:00:00Z", "6 days ago"],
    ["2026-10-04T12:00:00Z", "2 months ago"],
    ["2025-11-01T12:00:00Z", "1 year ago"],
  ])("%s -> %s", (iso, expected) => {
    expect(formatAgo(iso, now)).toBe(expected);
  });

  it("treats a time in the future as just now", () => {
    expect(formatAgo("2026-12-03T12:05:00Z", now)).toBe("just now");
  });
});

describe("formatHours", () => {
  it("rounds big totals to whole hours with separators", () => {
    expect(formatHours(1842 * 3600)).toBe("1,842h");
    expect(formatHours(10 * 3600 + 20 * 60)).toBe("10h");
  });

  it("keeps the minutes under 10 hours, so small totals stay distinct", () => {
    expect(formatHours(6300)).toBe("1h 45m");
    expect(formatHours(45 * 60)).toBe("45m");
  });
});
