import type { Editor, LeaderboardEntry, StatsRange, StatsResponse } from "@forkyou/shared";
import { type Movement, movementText, rankMovement } from "./board";
import type { EmberLine } from "./ember";
import { formatDuration, percent } from "./format";
import { languageName } from "./languages";

const WEEKDAY = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MONTH = [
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
const RANGE_DAYS: Record<StatsRange, number> = { "7d": 7, "30d": 30, "365d": 365 };

/** The range tabs and the total tile's label. */
export const RANGE_LABEL: Record<StatsRange, string> = {
  "7d": "7 days",
  "30d": "30 days",
  "365d": "Year",
};
export const TOTAL_LABEL: Record<StatsRange, string> = {
  "7d": "Last 7 days",
  "30d": "Last 30 days",
  "365d": "Last 12 months",
};
const PERIOD: Record<StatsRange, string> = {
  "7d": "this week",
  "30d": "in the last 30 days",
  "365d": "this year",
};

function parse(day: string) {
  const [y, m, d] = day.split("-").map(Number) as [number, number, number];
  const date = new Date(Date.UTC(y, m - 1, d));
  return { y, m, d, weekday: WEEKDAY[date.getUTCDay()] ?? "", month: MONTH[m - 1] ?? "" };
}

function days(n: number) {
  return n === 1 ? "1 day" : `${n} days`;
}

export type Rank = {
  rank: number;
  /** The person one place up, and how far behind them you are; null at #1. */
  ahead: { username: string; gapSeconds: number } | null;
  /** How you moved since yesterday (ADR 0016), or null if you didn't or it's unknown. */
  movement: Movement | null;
};

/** Your place on this week's board (its top 100), or null when you're not on it. */
export function findRank(entries: LeaderboardEntry[], username: string): Rank | null {
  const i = entries.findIndex((e) => e.username === username);
  const me = entries[i];
  if (!me) return null;
  const above = entries[i - 1];
  return {
    rank: me.rank,
    ahead: above
      ? { username: above.username, gapSeconds: Math.max(0, above.totalSeconds - me.totalSeconds) }
      : null,
    movement: rankMovement(me),
  };
}

/**
 * "Showing the last 7 days, Saturday 14 to Friday 20 November, in Asia/Kolkata time." The month
 * and year are only repeated when they change.
 */
export function showing(range: StatsRange, dayList: Array<{ day: string }>, timeZone: string) {
  const first = dayList[0];
  const last = dayList[dayList.length - 1];
  const period = `the last ${RANGE_DAYS[range]} days`;
  if (!first || !last) return { period, span: "", timeZone };
  const a = parse(first.day);
  const b = parse(last.day);
  const end = `${b.weekday} ${b.d} ${b.month}`;
  const start =
    a.y !== b.y
      ? `${a.weekday} ${a.d} ${a.month} ${a.y}`
      : a.m !== b.m
        ? `${a.weekday} ${a.d} ${a.month}`
        : `${a.weekday} ${a.d}`;
  return { period, span: `${start} to ${end}${a.y !== b.y ? ` ${b.y}` : ""}`, timeZone };
}

/** The notes under the four tiles, from the real numbers. */
export function tileNotes(stats: StatsResponse, rank: Rank | null, hidden: boolean) {
  const today = stats.days[stats.days.length - 1]?.seconds ?? 0;
  const average = stats.highlights.dailyAverageSeconds;
  const n = stats.days.length;
  const active = stats.highlights.activeDays;
  const { current, longest } = stats.streak;

  const todayNote =
    today > 0
      ? `So far. Your daily average is ${formatDuration(average)}.`
      : average > 0
        ? `Nothing yet today. Your daily average is ${formatDuration(average)}.`
        : "Nothing yet today.";
  const totalNote =
    active === 0
      ? "Nothing yet."
      : active === n
        ? `Coded on all ${n} days.`
        : `Coded on ${active} of ${n} days.`;
  const streakNote =
    longest === 0
      ? "Code today to start one."
      : current === longest
        ? "Your longest yet."
        : `Your longest is ${longest}.`;
  const standing =
    rank === null
      ? "Not in the top 100 yet."
      : rank.ahead === null
        ? "Top of the board."
        : `${formatDuration(rank.ahead.gapSeconds)} behind #${rank.rank - 1}.`;
  const rankNote = hidden
    ? "You're hidden from the board."
    : rank?.movement
      ? // This week's rank, so compared with yesterday. Never who you passed: off the
        // leaderboard nobody is named (docs/brand.md → Voice).
        `${movementText(rank.movement, "week")}. ${standing}`
      : standing;

  return { today, todayNote, totalNote, streakNote, rankNote };
}

/**
 * Ember's lines in the profile header, in order: your streak, your best day, the person to pass,
 * your top language. Lines without numbers behind them are left out (docs/brand.md → Ember).
 */
export function headerLines(
  username: string,
  stats: StatsResponse,
  rank: Rank | null,
): EmberLine[] {
  const { current, longest } = stats.streak;
  if (stats.totalSeconds === 0 && current === 0) {
    return [
      { mood: "sleep", text: "Nothing tracked yet. Connect your editor and I'll start counting." },
    ];
  }

  const lines: EmberLine[] = [];
  if (current > 0) {
    lines.push(
      current < longest
        ? {
            mood: "party",
            text: `${days(current)} in a row, ${username}! ${longest - current + 1} more and you beat your record.`,
          }
        : { mood: "party", text: `${days(current)} in a row, ${username}! That's your record.` },
    );
  }

  const best = stats.highlights.bestDay;
  if (best) {
    const p = parse(best.day);
    const when = stats.range === "7d" ? p.weekday : `${p.weekday} ${p.d} ${p.month}`;
    lines.push({
      mood: "shades",
      text: `${when} was your best day ${PERIOD[stats.range]}: ${formatDuration(best.seconds)}. Show-off.`,
    });
  }

  if (rank?.ahead) {
    lines.push({
      mood: "focus",
      text: `${formatDuration(rank.ahead.gapSeconds)} behind ${rank.ahead.username} at #${rank.rank - 1}. One good session and you pass them.`,
    });
  } else if (rank) {
    lines.push({ mood: "shades", text: "#1 this week. Everyone's chasing you now." });
  }

  const [top, next] = stats.languages;
  if (top && stats.totalSeconds > 0) {
    const share = `${languageName(top.language)} is ${percent(top.seconds, stats.totalSeconds)}% of your time ${PERIOD[stats.range]}.`;
    lines.push({
      mood: "happy",
      text: next ? `${share} ${languageName(next.language)} comes next.` : share,
    });
  }
  return lines;
}

/** "+3 more: Markdown, YAML and Shell, 1h 15m together", or null when there's nothing more. */
export function moreLanguages(languages: StatsResponse["languages"], shown: number): string | null {
  const rest = languages.slice(shown);
  if (rest.length === 0) return null;
  const names = rest.map((l) => languageName(l.language));
  const list =
    names.length === 1
      ? names[0]
      : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
  const seconds = rest.reduce((sum, l) => sum + l.seconds, 0);
  return `+${rest.length} more: ${list}, ${formatDuration(seconds)} ${rest.length === 1 ? "" : "together"}`.trim();
}

const EDITOR_NAMES: Record<Editor, string> = {
  vscode: "VS Code",
  jetbrains: "JetBrains IDEs",
  vim: "Vim",
  other: "Other editors",
};

/** "vscode" -> "VS Code". Unknown ids are shown as they are. */
export function editorName(editor: string): string {
  return EDITOR_NAMES[editor as Editor] ?? editor;
}
