import { describe, expect, it } from "vitest";
import {
  activeDaysThisYear,
  anniversaryYears,
  fullWeekends,
  hasComeback,
  longestStreak,
  perfectWeeks,
  tiersReached,
} from "./badge-rules.js";

function consecutiveDays(first: string, n: number): string[] {
  const start = Date.parse(first);
  return Array.from({ length: n }, (_, i) =>
    new Date(start + i * 86_400_000).toISOString().slice(0, 10),
  );
}

describe("tiersReached", () => {
  it("counts the thresholds a value reaches", () => {
    expect(tiersReached("night-owl", 4)).toBe(0);
    expect(tiersReached("night-owl", 5)).toBe(1);
    expect(tiersReached("night-owl", 99)).toBe(2);
    expect(tiersReached("night-owl", 100)).toBe(3);
  });

  it("treats a one-tier badge as reached or not", () => {
    expect(tiersReached("bonfire", 29)).toBe(0);
    expect(tiersReached("bonfire", 400)).toBe(1);
  });
});

describe("longestStreak", () => {
  it("is the longest run, even one that broke long ago", () => {
    expect(
      longestStreak([...consecutiveDays("2026-01-01", 30), ...consecutiveDays("2026-11-10", 3)]),
    ).toBe(30);
  });

  it("is 0 with no active days", () => {
    expect(longestStreak([])).toBe(0);
  });
});

describe("perfectWeeks", () => {
  it("counts Monday-to-Sunday weeks with all seven days", () => {
    // 9 to 15 November 2026 is a full week; 16 November starts the next one.
    expect(perfectWeeks(consecutiveDays("2026-11-09", 8))).toBe(1);
  });

  it("doesn't count seven days in a row that straddle two weeks", () => {
    expect(perfectWeeks(consecutiveDays("2026-11-11", 7))).toBe(0);
  });
});

describe("fullWeekends", () => {
  it("counts weekends with both the Saturday and the Sunday", () => {
    expect(fullWeekends(["2026-11-07", "2026-11-08", "2026-11-14", "2026-11-15"])).toBe(2);
  });

  it("doesn't count a Sunday and the next Saturday, or one day alone", () => {
    expect(fullWeekends(["2026-11-08", "2026-11-14"])).toBe(0);
  });
});

describe("hasComeback", () => {
  it("is a 7-day run right after 30 days away", () => {
    // Last coded 1 October; 2 to 31 October are 30 days without coding.
    expect(hasComeback(["2026-10-01", ...consecutiveDays("2026-11-01", 7)])).toBe(true);
  });

  it("needs the full 30 days away", () => {
    expect(hasComeback(["2026-10-02", ...consecutiveDays("2026-11-01", 7)])).toBe(false);
  });

  it("needs 7 days in a row after the break", () => {
    expect(hasComeback(["2026-10-01", ...consecutiveDays("2026-11-01", 6)])).toBe(false);
  });

  it("doesn't count your first week ever", () => {
    expect(hasComeback(consecutiveDays("2026-11-01", 7))).toBe(false);
  });
});

describe("anniversaryYears", () => {
  it("counts each year that's over and had 100 active days", () => {
    const active = [...consecutiveDays("2024-03-01", 100), ...consecutiveDays("2025-03-01", 99)];

    expect(anniversaryYears(active, "2024-01-15", "2026-11-16")).toEqual([1]);
  });

  it("waits until the year is over", () => {
    expect(
      anniversaryYears(consecutiveDays("2026-01-01", 200), "2025-12-01", "2026-11-30"),
    ).toEqual([]);
    expect(
      anniversaryYears(consecutiveDays("2026-01-01", 200), "2025-12-01", "2026-12-01"),
    ).toEqual([1]);
  });

  it("counts a year from a 29 February join to the 1st of March", () => {
    expect(
      anniversaryYears(consecutiveDays("2024-03-01", 100), "2024-02-29", "2025-03-01"),
    ).toEqual([1]);
    expect(
      anniversaryYears(consecutiveDays("2024-03-01", 100), "2024-02-29", "2025-02-28"),
    ).toEqual([]);
  });
});

describe("activeDaysThisYear", () => {
  it("counts from the last anniversary of the day you joined", () => {
    // The year began on 25 December 2025: 15 days of the first run, and all 5 in November.
    const active = [...consecutiveDays("2025-12-20", 20), ...consecutiveDays("2026-11-10", 5)];

    expect(activeDaysThisYear(active, "2024-12-25", "2026-11-14")).toBe(20);
  });
});
