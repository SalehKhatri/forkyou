import type { StatsRange } from "@forkyou/shared";
import type { EmberLine } from "./ember";
import { formatDuration } from "./format";

/** One row of the "Day by day" chart: a day, or a month in the year view. */
export type DayRow = {
  key: string;
  /** "Mon" ("Today" for today), or "Nov" in the year view. */
  name: string;
  /** "14 Nov", or "2026" in the year view. */
  sub: string;
  /** For screen readers: "Saturday, 14 November: 2h 14m". */
  label: string;
  seconds: number;
  /** How many of the row's lights are lit. */
  lit: number;
  tone: "today" | "best" | "normal";
};

export type DayChart = {
  rows: DayRow[];
  /** Lights per row, the same for every row so they line up. */
  lights: number;
  /** What one light stands for: 1,800 s (30 minutes) by day, 36,000 s (10 hours) by month. */
  unitSeconds: number;
  /** The legend's right-hand end: the time a full row stands for. */
  fullLabel: string;
  range: StatsRange;
  /** The year view, one row per month. */
  byMonth: boolean;
  /** The mean of the rows with any time, so equal to the API's daily average by day. */
  averageSeconds: number;
};

const PERIOD: Record<StatsRange, string> = {
  "7d": "this week",
  "30d": "in these 30 days",
  "365d": "this year",
};

const DAY_UNIT = 30 * 60;
const MONTH_UNIT = 10 * 60 * 60;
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

/**
 * Builds the "Day by day" chart from the stats API's days (one per local calendar day, oldest
 * first). The year view groups them into months, where each light is 10 hours instead of 30
 * minutes. Today is cyan and the best row amber, as on the profile design.
 */
export function buildDayChart(
  days: Array<{ day: string; seconds: number }>,
  range: StatsRange,
  today: string,
): DayChart {
  const byMonth = range === "365d";
  const unitSeconds = byMonth ? MONTH_UNIT : DAY_UNIT;

  let raw: Array<Omit<DayRow, "lit" | "tone"> & { isToday: boolean }>;
  if (byMonth) {
    const months = new Map<string, number>();
    for (const d of days) {
      const key = d.day.slice(0, 7);
      months.set(key, (months.get(key) ?? 0) + d.seconds);
    }
    const thisMonth = today.slice(0, 7);
    raw = [...months].map(([key, seconds]) => {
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
  } else {
    raw = days.map((d) => {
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
    byMonth,
    averageSeconds,
  };
}

/**
 * What Ember says about a picked row: its label, then a comment from the real numbers
 * (docs/brand.md → Ember), compared with the average of the active rows.
 */
export function dayComment(row: DayRow, chart: DayChart): EmberLine {
  const say = (mood: EmberLine["mood"], comment: string): EmberLine => ({
    mood,
    text: `${row.label}. ${comment}`,
  });
  const unit = chart.byMonth ? "month" : "day";
  const average = chart.byMonth ? "monthly average" : "daily average";
  if (row.seconds === 0) {
    return say("sleep", chart.byMonth ? "A quiet month is allowed." : "Rest days count too.");
  }
  if (row.tone === "today") {
    return say(
      "focus",
      chart.byMonth ? "So far this month." : "So far today. The day isn't over yet.",
    );
  }
  if (row.tone === "best") {
    return say(
      "shades",
      `Your best ${unit} ${PERIOD[chart.range]}. I'm wearing the shades for it.`,
    );
  }
  if (!chart.byMonth && row.seconds < 30 * 60) {
    return say("happy", "A short one, and it still kept your streak going.");
  }
  const diff = row.seconds - chart.averageSeconds;
  return diff >= 0
    ? say("happy", `${formatDuration(diff)} above your ${average}.`)
    : say("happy", `${formatDuration(-diff)} under your ${average}. That's fine.`);
}
