import { describe, expect, it } from "vitest";
import {
  buildDayChart,
  type DayChart,
  type DayRow,
  dayComment,
  PAGE_SIZE,
  pageCount,
  pageLabel,
  pageOf,
} from "./day-rows";

const H = 3600;
const M = 60;

const WEEK = [
  { day: "2026-11-09", seconds: 1 * H + 30 * M },
  { day: "2026-11-10", seconds: 0 },
  { day: "2026-11-11", seconds: 4 * H },
  { day: "2026-11-12", seconds: 10 * M },
  { day: "2026-11-13", seconds: 2 * H },
  { day: "2026-11-14", seconds: 2 * H + 14 * M },
  { day: "2026-11-15", seconds: 45 * M },
];

function row(overrides: Partial<DayRow>): DayRow {
  return {
    key: "2026-11-12",
    name: "Thu",
    sub: "12 Nov",
    label: "Thursday, 12 November: 2h 0m",
    seconds: 2 * H,
    lit: 4,
    tone: "normal",
    ...overrides,
  };
}

describe("buildDayChart by day", () => {
  const chart = buildDayChart(WEEK, "7d", "2026-11-15");

  it("names each row by weekday and date", () => {
    expect(chart.rows.map((r) => [r.name, r.sub])).toEqual([
      ["Mon", "9 Nov"],
      ["Tue", "10 Nov"],
      ["Wed", "11 Nov"],
      ["Thu", "12 Nov"],
      ["Fri", "13 Nov"],
      ["Sat", "14 Nov"],
      ["Today", "15 Nov"],
    ]);
  });

  it("labels each row in full for screen readers", () => {
    expect(chart.rows[5]?.label).toBe("Saturday, 14 November: 2h 14m");
  });

  it("lights one light per 30 minutes, at least one for any time at all", () => {
    expect(chart.rows.map((r) => r.lit)).toEqual([3, 0, 8, 1, 4, 4, 2]);
    expect(chart.unitSeconds).toBe(30 * M);
  });

  it("averages the days with any time, like the API's daily average", () => {
    expect(chart.averageSeconds).toBe(Math.round((10 * H + 39 * M) / 6));
    expect(chart.group).toBe("day");
  });

  it("keeps rows at least 13 lights long", () => {
    expect(chart.lights).toBe(13);
    expect(chart.fullLabel).toBe("6h 30m");
  });

  it("grows the rows to fit the longest day", () => {
    const long = buildDayChart(
      [{ day: "2026-11-15", seconds: 9 * H + 10 * M }],
      "7d",
      "2026-11-15",
    );
    expect(long.lights).toBe(19);
    expect(long.fullLabel).toBe("9h 30m");
  });

  it("marks today and the best day, today winning when they're the same", () => {
    expect(chart.rows.map((r) => r.tone)).toEqual([
      "normal",
      "normal",
      "best",
      "normal",
      "normal",
      "normal",
      "today",
    ]);
    const bestToday = buildDayChart(WEEK, "7d", "2026-11-11");
    expect(bestToday.rows[2]?.tone).toBe("today");
  });

  it("marks no best day in an empty week", () => {
    const empty = buildDayChart(
      [
        { day: "2026-11-14", seconds: 0 },
        { day: "2026-11-15", seconds: 0 },
      ],
      "7d",
      "2026-11-15",
    );
    expect(empty.rows.map((r) => [r.tone, r.lit])).toEqual([
      ["normal", 0],
      ["today", 0],
    ]);
  });
});

describe("buildDayChart by month", () => {
  const chart = buildDayChart(
    [
      { day: "2026-10-30", seconds: 20 * H },
      { day: "2026-10-31", seconds: 12 * H },
      { day: "2026-11-01", seconds: 52 * H },
      { day: "2026-12-01", seconds: 3 * H },
    ],
    "365d",
    "2026-12-01",
  );

  it("groups days into months", () => {
    expect(chart.rows.map((r) => [r.key, r.name, r.sub, r.seconds])).toEqual([
      ["2026-10", "Oct", "2026", 32 * H],
      ["2026-11", "Nov", "2026", 52 * H],
      ["2026-12", "Dec", "2026", 3 * H],
    ]);
    expect(chart.rows[1]?.label).toBe("November 2026: 52h 0m");
  });

  it("lights one light per 10 hours", () => {
    expect(chart.rows.map((r) => r.lit)).toEqual([3, 5, 1]);
    expect(chart.unitSeconds).toBe(10 * H);
    expect(chart.fullLabel).toBe("130h 0m");
  });

  it("averages the months with any time", () => {
    expect(chart.averageSeconds).toBe(29 * H);
    expect(chart.group).toBe("month");
  });

  it("marks this month and the best month", () => {
    expect(chart.rows.map((r) => r.tone)).toEqual(["normal", "best", "today"]);
  });
});

describe("dayComment", () => {
  const week: DayChart = {
    rows: [],
    lights: 13,
    unitSeconds: 30 * M,
    fullLabel: "6h 30m",
    range: "7d",
    group: "day",
    averageSeconds: 2 * H,
  };
  const year: DayChart = { ...week, range: "365d", group: "month", averageSeconds: 30 * H };

  it("rests on a day with nothing", () => {
    expect(dayComment(row({ label: "Tuesday, 10 November: 0m", seconds: 0 }), week)).toEqual({
      mood: "sleep",
      text: "Tuesday, 10 November: 0m. Rest days count too.",
    });
  });

  it("reminds that today isn't over", () => {
    expect(dayComment(row({ tone: "today" }), week)).toEqual({
      mood: "focus",
      text: "Thursday, 12 November: 2h 0m. So far today. The day isn't over yet.",
    });
  });

  it("wears the shades for the best day of the range", () => {
    expect(dayComment(row({ tone: "best" }), week)).toEqual({
      mood: "shades",
      text: "Thursday, 12 November: 2h 0m. Your best day this week. I'm wearing the shades for it.",
    });
    expect(dayComment(row({ tone: "best" }), { ...week, range: "30d" }).text).toBe(
      "Thursday, 12 November: 2h 0m. Your best day in these 30 days. I'm wearing the shades for it.",
    );
  });

  it("counts a short day towards the streak", () => {
    expect(dayComment(row({ label: "Thursday, 12 November: 10m", seconds: 10 * M }), week)).toEqual(
      {
        mood: "happy",
        text: "Thursday, 12 November: 10m. A short one, and it still kept your streak going.",
      },
    );
  });

  it("says how far above the average a day was", () => {
    expect(
      dayComment(row({ label: "Thursday, 12 November: 3h 15m", seconds: 3 * H + 15 * M }), week),
    ).toEqual({
      mood: "happy",
      text: "Thursday, 12 November: 3h 15m. 1h 15m above your daily average.",
    });
  });

  it("says how far below the average a day was, kindly", () => {
    expect(dayComment(row({ label: "Thursday, 12 November: 40m", seconds: 40 * M }), week)).toEqual(
      {
        mood: "happy",
        text: "Thursday, 12 November: 40m. 1h 20m under your daily average. That's fine.",
      },
    );
  });

  it("compares a month with the monthly average", () => {
    const month = row({ label: "October 2026: 32h 0m", seconds: 32 * H });
    expect(dayComment(month, year)).toEqual({
      mood: "happy",
      text: "October 2026: 32h 0m. 2h 0m above your monthly average.",
    });
  });

  it("wears the shades for the best month", () => {
    const month = row({ label: "November 2026: 52h 0m", seconds: 52 * H, tone: "best" });
    expect(dayComment(month, year).text).toBe(
      "November 2026: 52h 0m. Your best month this year. I'm wearing the shades for it.",
    );
  });

  it("says this month is still going", () => {
    const month = row({ label: "December 2026: 3h 0m", seconds: 3 * H, tone: "today" });
    expect(dayComment(month, year)).toEqual({
      mood: "focus",
      text: "December 2026: 3h 0m. So far this month.",
    });
  });

  it("allows a quiet month", () => {
    const month = row({ label: "March 2026: 0m", seconds: 0 });
    expect(dayComment(month, year)).toEqual({
      mood: "sleep",
      text: "March 2026: 0m. A quiet month is allowed.",
    });
  });
});

describe("pages", () => {
  // Thursday 22 October to Friday 20 November: 30 days.
  const days = Array.from({ length: 30 }, (_, k) => ({
    day: new Date(Date.UTC(2026, 9, 22 + k)).toISOString().slice(0, 10),
    seconds: k === 0 ? 9 * H : H,
  }));
  const chart = buildDayChart(days, "30d", "2026-11-20");

  it("has a row per day over 30 days, on one scale", () => {
    expect(chart.rows).toHaveLength(30);
    expect(chart.group).toBe("day");
    expect(chart.lights).toBe(18);
  });

  it("pages 7 rows at a time, every page full, only the newest overlapping", () => {
    expect(PAGE_SIZE).toBe(7);
    expect(pageCount(chart.rows)).toBe(5);
    const covers = (page: number) => pageLabel(pageOf(chart.rows, page), "day");
    expect([4, 3, 2, 1, 0].map(covers)).toEqual([
      "22 to 28 Oct",
      "29 Oct to 4 Nov",
      "5 to 11 Nov",
      "12 to 18 Nov",
      "14 to 20 Nov",
    ]);
    expect([0, 1, 2, 3, 4].map((k) => pageOf(chart.rows, k).length)).toEqual([7, 7, 7, 7, 7]);
  });

  it("labels what a page covers", () => {
    expect(pageLabel(pageOf(chart.rows, 0), "day")).toBe("14 to 20 Nov");
    expect(pageLabel(pageOf(chart.rows, 3), "day")).toBe("29 Oct to 4 Nov");
    expect(pageLabel([], "day")).toBe("");
  });

  it("labels pages of months, with both years when they differ", () => {
    const year = buildDayChart(
      Array.from({ length: 365 }, (_, k) => ({
        day: new Date(Date.UTC(2025, 11, 5 + k)).toISOString().slice(0, 10),
        seconds: H,
      })),
      "365d",
      "2026-12-04",
    );
    expect(year.rows).toHaveLength(13);
    expect(pageCount(year.rows)).toBe(2);
    expect(pageLabel(pageOf(year.rows, 0), "month")).toBe("Jun to Dec 2026");
    expect(pageLabel(pageOf(year.rows, 1), "month")).toBe("Dec 2025 to Jun 2026");
  });

  it("is a single page for 7 days", () => {
    expect(pageCount(buildDayChart(days.slice(-7), "7d", "2026-11-20").rows)).toBe(1);
  });
});
