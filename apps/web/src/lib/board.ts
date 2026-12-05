import type { LeaderboardEntry, LeaderboardRange } from "@forkyou/shared";
import type { EmberLine } from "./ember";
import { formatDuration, percent } from "./format";

/** The time-window dropdown. The API's windows are rolling, so the labels say so. */
export const WINDOW_LABEL: Record<LeaderboardRange, string> = {
  day: "Last 24 hours",
  week: "Last 7 days",
  month: "Last 30 days",
};

/** The board opens on the last 24 hours. */
export const DEFAULT_WINDOW: LeaderboardRange = "day";

/** "Your spot today", "… this week", "… this month", for the card's heading. */
export const SPOT_HEADING: Record<LeaderboardRange, string> = {
  day: "Your spot today",
  week: "Your spot this week",
  month: "Your spot this month",
};

export type Goal = {
  /** "Pass tove", "Reach the top 10". */
  title: string;
  /** "for #11", "pass matz". */
  sub: string;
  /** How much more time it takes to get there. */
  leftSeconds: number;
  /** Your time as a share of the target's, 0 to 100, for the progress bar. */
  progress: number;
  /** Passing the next person is cyan (you); a milestone like the top 10 is amber (a win). */
  tone: "accent" | "win";
};

export type Spot = {
  rank: number;
  seconds: number;
  goals: Goal[];
  /** The person right behind you, and by how much; null at the bottom of the board. */
  behind: { username: string; rank: number; gapSeconds: number } | null;
};

/** The milestones worth chasing once the next person is passed, nearest first. */
const MILESTONES = [
  { top: 3, title: "Reach the top 3" },
  { top: 10, title: "Reach the top 10" },
];

/**
 * Where you are on a board and what to chase next: the person above you, and then the next
 * milestone (top 10, then top 3) unless passing that person already gets you there. Null when
 * you're not on the board. Every number comes from the board itself.
 */
export function findSpot(entries: LeaderboardEntry[], username: string): Spot | null {
  const i = entries.findIndex((e) => e.username === username);
  const me = entries[i];
  if (!me) return null;

  const goal = (
    target: LeaderboardEntry,
    title: string,
    sub: string,
    tone: Goal["tone"],
  ): Goal => ({
    title,
    sub,
    leftSeconds: Math.max(0, target.totalSeconds - me.totalSeconds),
    progress: percent(me.totalSeconds, target.totalSeconds),
    tone,
  });

  const goals: Goal[] = [];
  const above = entries[i - 1];
  if (above) goals.push(goal(above, `Pass ${above.username}`, `for #${above.rank}`, "accent"));
  // The milestone the person above doesn't already get you: passing #11 is reaching the top 10.
  const milestone = [...MILESTONES].reverse().find((m) => me.rank > m.top + 1);
  const target = milestone && entries.find((e) => e.rank === milestone.top);
  if (milestone && target) {
    goals.push(goal(target, milestone.title, `pass ${target.username}`, "win"));
  }

  const below = entries[i + 1];
  return {
    rank: me.rank,
    seconds: me.totalSeconds,
    goals,
    behind: below
      ? {
          username: below.username,
          rank: below.rank,
          gapSeconds: Math.max(0, me.totalSeconds - below.totalSeconds),
        }
      : null,
  };
}

/** "ken at #13 is 38m behind you." */
export function behindNote(spot: Spot): string | null {
  const b = spot.behind;
  return b ? `${b.username} at #${b.rank} is ${formatDuration(b.gapSeconds)} behind you.` : null;
}

/** How a gap feels, so Ember doesn't say the same thing about 5 minutes and 5 hours. */
function sizeUp(seconds: number): string {
  if (seconds < 30 * 60) return "One short session does it.";
  if (seconds < 2 * 3600) return "That's one long afternoon.";
  return "Chip away at it.";
}

/** Ember's lines beside your spot, in order: the next person, the milestone, who's behind. */
export function spotLines(spot: Spot): EmberLine[] {
  const lines: EmberLine[] = [];
  const [next, milestone] = spot.goals;
  if (spot.rank === 1) {
    lines.push({ mood: "shades", text: "#1. Everyone's chasing you now." });
  } else if (next) {
    const name = next.title.replace(/^Pass /, "");
    lines.push({
      mood: "focus",
      text: `${formatDuration(next.leftSeconds)} to pass ${name}. ${sizeUp(next.leftSeconds)}`,
    });
  }
  if (milestone) {
    lines.push({
      mood: "party",
      text: `${formatDuration(milestone.leftSeconds)} more and ${milestone.title.replace(/^Reach /, "")} is yours.`,
    });
  }
  if (spot.behind) {
    lines.push({
      mood: "happy",
      text: `You're ${formatDuration(spot.behind.gapSeconds)} ahead of ${spot.behind.username}. Keep the gap.`,
    });
  }
  return lines;
}

/**
 * What to say when you're signed in but not on the board: how much the last place has, when the
 * board is full, so there's a number to aim for.
 */
export function offBoardNote(entries: LeaderboardEntry[]): string {
  const last = entries[entries.length - 1];
  if (!last || entries.length < 100) return "Code a little and you're on it.";
  return `#100 has ${formatDuration(last.totalSeconds)}. Get past that and you're on it.`;
}

/** "37 people coding right now"; nothing when nobody is, so the landing page never says "0". */
export function codingNowLabel(count: number): string | null {
  if (count <= 0) return null;
  return `${count} ${count === 1 ? "person" : "people"} coding right now`;
}
