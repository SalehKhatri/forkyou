import type { StatsRange } from "@forkyou/shared";
import type { EmberLine } from "./ember";
import { formatDuration } from "./format";

/** One row of the "Day by day" chart: a day, or a month over a year. */
export type DayRow = {
  key: string;
  /** "Mon" ("Today" for today), or "Nov" by month. */
  name: string;
  /** "14 Nov", or "2026" by month. */
  sub: string;
  /** For screen readers: "Saturday, 14 November: 2h 14m". */
  label: string;
  seconds: number;
  /** How many of the row's lights are lit. */
  lit: number;
  tone: "today" | "best" | "normal";
};

export type RowGroup = "day" | "month";

export type DayChart = {
  rows: DayRow[];
  /** Lights per row, the same for every row so they line up. */
  lights: number;
  /** What one light stands for: 30 minutes by day, 10 hours by month. */
  unitSeconds: number;
  /** The legend's right-hand end: the time a full row stands for. */
  fullLabel: string;
  range: StatsRange;
  /** What a row is: a day, or a month over a year. */
  group: RowGroup;
  /** The mean of the rows with any time, so equal to the API's daily average by day. */
  averageSeconds: number;
};

const PERIOD: Record<StatsRange, string> = {
  "7d": "this week",
  "30d": "in these 30 days",
  "365d": "this year",
};

const GROUP: Record<StatsRange, RowGroup> = { "7d": "day", "30d": "day", "365d": "month" };
const UNIT: Record<RowGroup, number> = { day: 30 * 60, month: 10 * 60 * 60 };
/** Rows never get shorter than this, so a light week doesn't look like a full one. */
const MIN_LIGHTS = 13;

const SHORT_DAY = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const LONG_DAY = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const SHORT_MONTH = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];
const LONG_MONTH = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

/** Parses "2026-11-14" as a calendar date, with no time zone involved. */
function parts(day: string) {
  const [y, m, d] = day.split("-").map(Number) as [number, number, number];
  const weekday = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return { y, m, d, weekday };
}

type RawRow = Omit<DayRow, "lit" | "tone"> & { isToday: boolean };

function byDay(days: Array<{ day: string; seconds: number }>, today: string): RawRow[] {
  return days.map((d) => {
    const p = parts(d.day);
    return {
      key: d.day,
      name: d.day === today ? "Today" : (SHORT_DAY[p.weekday] ?? ""),
      sub: `${p.d} ${SHORT_MONTH[p.m - 1]}`,
      label: `${LONG_DAY[p.weekday]}, ${p.d} ${LONG_MONTH[p.m - 1]}: ${formatDuration(d.seconds)}`,
      seconds: d.seconds,
      isToday: d.day === today,
    };
  });
}

function byMonth(days: Array<{ day: string; seconds: number }>, today: string): RawRow[] {
  const months = new Map<string, number>();
  for (const d of days) {
    const key = d.day.slice(0, 7);
    months.set(key, (months.get(key) ?? 0) + d.seconds);
  }
  const thisMonth = today.slice(0, 7);
  return [...months].map(([key, seconds]) => {
    const [y, m] = key.split("-").map(Number) as [number, number];
    return {
      key,
      name: SHORT_MONTH[m - 1] ?? "",
      sub: String(y),
      label: `${LONG_MONTH[m - 1]} ${y}: ${formatDuration(seconds)}`,
      seconds,
      isToday: key === thisMonth,
    };
  });
}

/**
 * Builds the "Day by day" chart from the stats API's days (one per local calendar day, oldest
 * first): a row per day, each light 30 minutes, or over a year a row per month, each light 10
 * hours. The lights share one scale across the whole range, so pages of it compare. Today (or
 * this month) is cyan and the best row amber.
 */
export function buildDayChart(
  days: Array<{ day: string; seconds: number }>,
  range: StatsRange,
  today: string,
): DayChart {
  const group = GROUP[range];
  const unitSeconds = UNIT[group];
  const raw = group === "day" ? byDay(days, today) : byMonth(days, today);

  const most = Math.max(0, ...raw.map((r) => r.seconds));
  const lights = Math.max(MIN_LIGHTS, Math.ceil(most / unitSeconds));
  const rows = raw.map(({ isToday, ...r }) => ({
    ...r,
    // Any time at all lights one, so a short day never looks like nothing.
    lit: r.seconds > 0 ? Math.max(1, Math.round(r.seconds / unitSeconds)) : 0,
    tone: isToday ? "today" : most > 0 && r.seconds === most ? "best" : "normal",
  })) satisfies DayRow[];

  const active = rows.filter((r) => r.seconds > 0);
  const averageSeconds =
    active.length > 0
      ? Math.round(active.reduce((sum, r) => sum + r.seconds, 0) / active.length)
      : 0;

  return {
    rows,
    lights,
    unitSeconds,
    fullLabel: formatDuration(lights * unitSeconds),
    range,
    group,
    averageSeconds,
  };
}

const QUIET: Record<RowGroup, string> = {
  day: "Rest days count too.",
  month: "A quiet month is allowed.",
};
const SO_FAR: Record<RowGroup, string> = {
  day: "So far today. The day isn't over yet.",
  month: "So far this month.",
};
const AVERAGE: Record<RowGroup, string> = {
  day: "daily average",
  month: "monthly average",
};

/**
 * What Ember says about a picked row: its label, then a comment from the real numbers
 * (docs/brand.md → Ember), compared with the average of the active rows.
 */
export function dayComment(row: DayRow, chart: DayChart): EmberLine {
  const say = (mood: EmberLine["mood"], comment: string): EmberLine => ({
    mood,
    text: `${row.label}. ${comment}`,
  });
  const { group } = chart;
  if (row.seconds === 0) return say("sleep", QUIET[group]);
  if (row.tone === "today") return say("focus", SO_FAR[group]);
  if (row.tone === "best") {
    return say(
      "shades",
      `Your best ${group} ${PERIOD[chart.range]}. I'm wearing the shades for it.`,
    );
  }
  if (group === "day" && row.seconds < 30 * 60) {
    return say("happy", "A short one, and it still kept your streak going.");
  }
  const diff = row.seconds - chart.averageSeconds;
  return diff >= 0
    ? say("happy", `${formatDuration(diff)} above your ${AVERAGE[group]}.`)
    : say("happy", `${formatDuration(-diff)} under your ${AVERAGE[group]}. That's fine.`);
}

/** Rows per page. Every view is this tall, so switching range or page never moves the layout. */
export const PAGE_SIZE = 7;

export function pageCount(rows: DayRow[]): number {
  return Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
}

/**
 * Page 0 is the newest rows, ending today; higher pages go back in time. Pages run on from the
 * first row without gaps or overlap, and every page is full: only the newest page, which always
 * ends today, overlaps the one before it when the rows don't divide into sevens.
 */
export function pageOf(rows: DayRow[], page: number): DayRow[] {
  const fromOldest = pageCount(rows) - 1 - page;
  const start = page === 0 ? Math.max(0, rows.length - PAGE_SIZE) : fromOldest * PAGE_SIZE;
  return rows.slice(start, start + PAGE_SIZE);
}

/** What a page covers: "14 to 20 Nov", "28 Nov to 4 Dec", "Jun to Dec 2026", "Dec 2025 to May 2026". */
export function pageLabel(rows: DayRow[], group: RowGroup): string {
  const first = rows[0];
  const last = rows[rows.length - 1];
  if (!first || !last) return "";
  const [y1, m1, d1] = first.key.split("-").map(Number) as [number, number, number];
  const [y2, m2, d2] = last.key.split("-").map(Number) as [number, number, number];
  const mon = (m: number) => SHORT_MONTH[m - 1] ?? "";
  if (group === "month") {
    return y1 === y2 ? `${mon(m1)} to ${mon(m2)} ${y2}` : `${mon(m1)} ${y1} to ${mon(m2)} ${y2}`;
  }
  if (y1 !== y2) return `${d1} ${mon(m1)} ${y1} to ${d2} ${mon(m2)} ${y2}`;
  return m1 === m2 ? `${d1} to ${d2} ${mon(m2)}` : `${d1} ${mon(m1)} to ${d2} ${mon(m2)}`;
}
