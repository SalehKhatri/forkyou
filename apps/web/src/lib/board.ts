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

/** Whose board: the public top 100, or you and your friends (ADR 0017). */
export type WhoseBoard = "everyone" | "friends";

/** The same heading on the friends board. */
export const FRIENDS_SPOT_HEADING: Record<LeaderboardRange, string> = {
  day: "Among your friends today",
  week: "Among your friends this week",
  month: "Among your friends this month",
};

/** 1st, 2nd, 3rd, 4th … 11th, 12th, 13th … 21st. */
export function ordinal(n: number): string {
  const tens = n % 100;
  if (tens >= 11 && tens <= 13) return `${n}th`;
  return `${n}${({ 1: "st", 2: "nd", 3: "rd" } as Record<number, string>)[n % 10] ?? "th"}`;
}

/** Each board's comparison point in words (ADR 0016, `RANK_CHANGE_HOURS`). */
export const CHANGE_SINCE: Record<LeaderboardRange, string> = {
  day: "in the last hour",
  week: "since yesterday",
  month: "since yesterday",
};

/** "today", "this week", "this month", for Ember's line about a pass. */
const PERIOD: Record<LeaderboardRange, string> = {
  day: "today",
  week: "this week",
  month: "this month",
};

/** How someone moved since the board's comparison point. */
export type Movement = { kind: "up" | "down"; places: number } | { kind: "new" };

/**
 * How someone moved, from their earlier rank: up or down some places, new (no time back then), or
 * null when they're where they were. A missing `previousRank` (an API that predates it) is
 * unknown, which also shows nothing, never "new" (ADR 0016).
 */
export function rankMovement(
  entry: Pick<LeaderboardEntry, "rank" | "previousRank">,
): Movement | null {
  if (entry.previousRank === undefined) return null;
  if (entry.previousRank === null) return { kind: "new" };
  const places = entry.previousRank - entry.rank;
  if (places > 0) return { kind: "up", places };
  if (places < 0) return { kind: "down", places: -places };
  return null;
}

/** "Up 3 places since yesterday", "New on the board in the last hour". */
export function movementText(movement: Movement, range: LeaderboardRange): string {
  const since = CHANGE_SINCE[range];
  if (movement.kind === "new") return `New on the board ${since}`;
  const places = movement.places === 1 ? "1 place" : `${movement.places} places`;
  return `${movement.kind === "up" ? "Up" : "Down"} ${places} ${since}`;
}

/**
 * Who you passed since the comparison point (ADR 0016): someone now below you who was above you
 * then, the one now closest below if there are several. Only if you moved up yourself, so a
 * person falling past you while you also dropped isn't a pass, and someone new hasn't passed
 * anyone yet. Only people on the board have earlier ranks, so only they can be named.
 */
export function passedSomeone(
  entries: LeaderboardEntry[],
  username: string,
): LeaderboardEntry | null {
  const me = entries.find((e) => e.username === username);
  const mine = me?.previousRank;
  if (!me || typeof mine !== "number" || mine <= me.rank) return null;
  return (
    entries.find(
      (e) => e.rank > me.rank && typeof e.previousRank === "number" && e.previousRank < mine,
    ) ?? null
  );
}

export type Goal = {
  /** "Pass tove", "Reach the top 10". */
  title: string;
  /** "for #11" ("for 2nd" among friends), "pass matz". */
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
  /** How you moved since the comparison point, and who you passed (ADR 0016). */
  movement: Movement | null;
  passed: string | null;
};

/** The milestones worth chasing once the next person is passed, nearest first. */
const MILESTONES = [
  { top: 3, title: "Reach the top 3" },
  { top: 10, title: "Reach the top 10" },
];

/**
 * Where you are on a board and what to chase next: the person above you, and then the next
 * milestone (top 10, then top 3) unless passing that person already gets you there. The friends
 * board (`board: "friends"`) has no milestones, since the top 10 of five people means nothing, and
 * names places as on its spot ("for 2nd"). Null
 * when you're not on the board. Every number comes from the board itself.
 */
export function findSpot(
  entries: LeaderboardEntry[],
  username: string,
  { board = "everyone" }: { board?: WhoseBoard } = {},
): Spot | null {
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
  if (above)
    goals.push(
      goal(
        above,
        `Pass ${above.username}`,
        `for ${board === "friends" ? ordinal(above.rank) : `#${above.rank}`}`,
        "accent",
      ),
    );
  // The milestone the person above doesn't already get you: passing #11 is reaching the top 10.
  const milestone =
    board === "everyone" ? [...MILESTONES].reverse().find((m) => me.rank > m.top + 1) : undefined;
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
    movement: rankMovement(me),
    passed: passedSomeone(entries, username)?.username ?? null,
  };
}

/** "ken at #13 is 38m behind you." ("ada in 2nd …" on the friends board). */
export function behindNote(spot: Spot, board: WhoseBoard = "everyone"): string | null {
  const b = spot.behind;
  if (!b) return null;
  const place = board === "friends" ? `in ${ordinal(b.rank)}` : `at #${b.rank}`;
  return `${b.username} ${place} is ${formatDuration(b.gapSeconds)} behind you.`;
}

/** How a gap feels, so Ember doesn't say the same thing about 5 minutes and 5 hours. */
function sizeUp(seconds: number): string {
  if (seconds < 30 * 60) return "One short session does it.";
  if (seconds < 2 * 3600) return "That's one long afternoon.";
  return "Chip away at it.";
}

/**
 * Ember's lines beside your spot, in order: who you passed, the next person, the milestone, who's
 * behind. The pass is the one place a line names someone you overtook (docs/brand.md → Voice).
 */
export function spotLines(
  spot: Spot,
  range: LeaderboardRange,
  board: WhoseBoard = "everyone",
): EmberLine[] {
  const lines: EmberLine[] = [];
  if (spot.passed) {
    lines.push({
      mood: "party",
      text: `You passed ${spot.passed}. You're #${spot.rank} ${PERIOD[range]}.`,
    });
  }
  const [next, milestone] = spot.goals;
  if (spot.rank === 1) {
    lines.push({
      mood: "shades",
      text:
        board === "friends"
          ? "First among your friends. They're all chasing you."
          : "#1. Everyone's chasing you now.",
    });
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
