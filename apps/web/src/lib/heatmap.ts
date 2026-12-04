import type { StatsRange } from "@forkyou/shared";
import type { EmberLine } from "./ember";
import { formatDuration } from "./format";

export const HEAT_DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const FULL_DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

/** The four six-hour bands over the hour labels, as on the profile design. */
export const DAY_PARTS = [
  { name: "Night", from: 0 },
  { name: "Morning", from: 6 },
  { name: "Afternoon", from: 12 },
  { name: "Evening", from: 18 },
] as const;

export type DayPart = (typeof DAY_PARTS)[number]["name"];

/** How many of each weekday a range holds, so a cell can show an average week. */
const WEEKS: Record<StatsRange, number> = { "7d": 1, "30d": 30 / 7, "365d": 365 / 7 };

/** 0 -> "12 am", 14 -> "2 pm". */
export function hourName(hour: number): string {
  const h = ((hour % 24) + 24) % 24;
  return `${h % 12 === 0 ? 12 : h % 12} ${h < 12 ? "am" : "pm"}`;
}

/** The labels above the columns: every third hour ("12am", "3am", …), the rest empty. */
export const HOUR_LABELS = Array.from({ length: 24 }, (_, h) =>
  h % 3 === 0 ? hourName(h).replace(" ", "") : "",
);

export type HeatCell = {
  day: number;
  hour: number;
  seconds: number;
  /** 0 for none, up to 1 for a full hour in an average week. */
  level: number;
  /** "Monday, 2 pm to 3 pm". */
  when: string;
  /** For screen readers: "Monday, 2 pm to 3 pm: 42m". */
  label: string;
};

/** "2 pm to 3 pm". */
function span(hour: number): string {
  return `${hourName(hour)} to ${hourName(hour + 1)}`;
}

/**
 * Turns the stats API's heatmap (7 rows, Monday first, of 24 hours of seconds, summed over the
 * range) into cells. The shade is the time in an average week, so a full hour is the brightest
 * in every range; the label keeps the real total.
 */
export function buildHeatmap(heatmap: number[][], range: StatsRange): HeatCell[][] {
  return HEAT_DAYS.map((_, day) =>
    Array.from({ length: 24 }, (_, hour) => {
      const seconds = heatmap[day]?.[hour] ?? 0;
      const when = `${FULL_DAYS[day]}, ${span(hour)}`;
      return {
        day,
        hour,
        seconds,
        level: Math.min(1, seconds / WEEKS[range] / 3600),
        when,
        label: `${when}: ${formatDuration(seconds)}`,
      };
    }),
  );
}

/** The cell with the most time, the first one on a tie; null when there's none at all. */
export function busiestCell(cells: HeatCell[][]): HeatCell | null {
  let best: HeatCell | null = null;
  for (const row of cells) {
    for (const cell of row) {
      if (cell.seconds > 0 && (best === null || cell.seconds > best.seconds)) best = cell;
    }
  }
  return best;
}

export type Peak = {
  part: DayPart;
  /** Weekdays or weekends, when one has at least twice the time a day of the other. */
  days: "weekday" | "weekend" | null;
  /** The busiest run of hours: [from, to), where `to` may pass midnight (25 = 1 am). */
  from: number;
  to: number;
};

/**
 * When someone codes most. The run of hours grows from the busiest hour while each neighbour has
 * at least half its time, and the part of day is the band holding the most time overall.
 */
export function findPeak(heatmap: number[][]): Peak | null {
  const byHour = Array.from({ length: 24 }, (_, h) =>
    heatmap.reduce((sum, row) => sum + (row[h] ?? 0), 0),
  );
  const most = Math.max(...byHour);
  if (most <= 0) return null;

  const at = (h: number) => byHour[((h % 24) + 24) % 24] ?? 0;
  let from = byHour.indexOf(most);
  let to = from + 1;
  while (to - from < 24 && at(from - 1) >= most / 2) from -= 1;
  while (to - from < 24 && at(to) >= most / 2) to += 1;
  if (from < 0) {
    from += 24;
    to += 24;
  }

  const partTotals = DAY_PARTS.map((p) => byHour.slice(p.from, p.from + 6).reduce((a, b) => a + b));
  const part = DAY_PARTS[partTotals.indexOf(Math.max(...partTotals))]?.name ?? "Afternoon";

  const dayTotal = (d: number) => heatmap[d]?.reduce((a, b) => a + b, 0) ?? 0;
  const weekday = [0, 1, 2, 3, 4].reduce((sum, d) => sum + dayTotal(d), 0) / 5;
  const weekend = (dayTotal(5) + dayTotal(6)) / 2;
  const days = weekday >= 2 * weekend ? "weekday" : weekend >= 2 * weekday ? "weekend" : null;

  return { part, days, from, to };
}

/** Ember's line beside the heatmap, from the real peak. */
export function peakComment(peak: Peak | null): EmberLine {
  if (peak === null) {
    return { mood: "sleep", text: "No hours here yet. Code a little and I'll find your peak." };
  }
  const when = `${peak.days ? `${peak.days} ` : ""}${peak.part.toLowerCase()}s`;
  const hours =
    peak.to - peak.from >= 24
      ? "at any hour"
      : `from ${hourName(peak.from)} to ${hourName(peak.to)}`;
  return { mood: "focus", text: `Your peak is ${when}, ${hours}.` };
}
