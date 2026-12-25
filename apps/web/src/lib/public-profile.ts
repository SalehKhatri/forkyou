import type { LeaderboardRange, PublicProfile } from "@forkyou/shared";
import type { EmberLine } from "./ember";
import { formatDuration } from "./format";
import { languageName } from "./languages";

/**
 * What someone's public profile (ADR 0028) says, from `GET /v1/users/:username`. Every line comes
 * from that response, so it never says more than the board already does, plus the streak.
 */

/** The 24-hour board is "today", as in board.ts. */
const BOARD: Record<LeaderboardRange, string> = {
  day: "today's",
  week: "this week's",
  month: "this month's",
};

export type PublicBoard = PublicProfile["boards"][number];

const ORDER: LeaderboardRange[] = ["day", "week", "month"];

/** Shortest window first. */
export function publicBoards(profile: Pick<PublicProfile, "boards">): PublicBoard[] {
  return [...profile.boards].sort((a, b) => ORDER.indexOf(a.range) - ORDER.indexOf(b.range));
}

/**
 * A place below the top 3 is left to the board panel under her, and the streak to its own card.
 * Third person, since the visitor is usually someone else.
 */
export function publicLines(profile: PublicProfile): EmberLine[] {
  const { username, week, codingNow } = profile;
  const best = publicBoards(profile).reduce<PublicBoard | null>(
    (top, b) => (top === null || b.rank < top.rank ? b : top),
    null,
  );
  const lines: EmberLine[] = [];
  if (best && best.rank <= 3) {
    lines.push({
      mood: "shades",
      text:
        best.rank === 1
          ? `#1 on ${BOARD[best.range]} board. Everyone's chasing ${username}.`
          : `#${best.rank} on ${BOARD[best.range]} board.`,
    });
  }
  if (codingNow) {
    lines.push({
      mood: "focus",
      text: codingNow.language
        ? `${username} is coding in ${languageName(codingNow.language)} right now. Shh.`
        : `${username} is coding right now. Shh.`,
    });
  }
  if (week.totalSeconds > 0) {
    const time = `${formatDuration(week.totalSeconds)} this week`;
    lines.push({
      mood: "happy",
      text: week.topLanguage ? `${time}, mostly ${languageName(week.topLanguage)}.` : `${time}.`,
    });
  }

  if (lines.length === 0) {
    lines.push({ mood: "sleep", text: `Nothing from ${username} this week. Yet.` });
  }
  return lines;
}
