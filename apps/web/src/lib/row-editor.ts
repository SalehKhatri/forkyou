import {
  BADGE_IDS,
  BADGES,
  type BadgeId,
  isMomentUnlock,
  type LeaderboardEntry,
  MAX_PINNED_BADGES,
  type MeBadgesResponse,
  type PublicRow,
  ROW_STYLE_IDS,
  ROW_STYLES,
  type RowStyle,
  TITLE_IDS,
  TITLES,
  type TitleId,
  type Unlock,
} from "@forkyou/shared";
import type { BoardRowEntry } from "@/components/board/board-row";
import { tierName } from "./badges";

/**
 * The rules behind "Customise your row" (ADR 0026): what you may pick, why the rest is locked,
 * the preview around you and the line under it. The API checks the same rules when you save.
 */

/** Your best tier of each badge earned. */
export function earnedTiers(data: MeBadgesResponse): Map<BadgeId, number> {
  const best = new Map<BadgeId, number>();
  for (const e of data.earned) best.set(e.badge, Math.max(best.get(e.badge) ?? 0, e.tier));
  return best;
}

export type Option<Id> = {
  id: Id;
  label: string;
  /** Null when you can pick it; otherwise what's in the way, said plainly. */
  locked: string | null;
  /** Under the label: "For everyone", "Unlocked by Kindling", "Earn Top 10". */
  note: string;
};

/**
 * `saved` is the choice already on your row: hiding moment badges keeps it without showing it
 * (ADR 0026), so it stays pickable rather than locked once you look at something else.
 */
function lockOf(
  unlock: Unlock | null,
  earned: ReadonlyMap<BadgeId, number>,
  showMoments: boolean,
  saved = false,
): Pick<Option<string>, "locked" | "note"> {
  if (unlock === null) return { locked: null, note: "For everyone" };
  const name =
    BADGES[unlock.badge].name + (unlock.tier > 1 ? ` ${["", "", "II", "III"][unlock.tier]}` : "");
  if ((earned.get(unlock.badge) ?? 0) < unlock.tier)
    return { locked: `Earn ${name}`, note: `Earn ${name}` };
  if (isMomentUnlock(unlock) && !showMoments) {
    return saved
      ? { locked: null, note: "Kept, but hidden for now" }
      : { locked: "Show your moment badges to use it", note: "Moment badges are hidden" };
  }
  return { locked: null, note: `Unlocked by ${name}` };
}

/** Row styles; `saved` is the style already on your row. */
export function styleOptions(
  earned: ReadonlyMap<BadgeId, number>,
  showMoments: boolean,
  saved?: RowStyle,
): Option<RowStyle>[] {
  return ROW_STYLE_IDS.map((id) => ({
    id,
    label: ROW_STYLES[id].name,
    ...lockOf(ROW_STYLES[id].unlock, earned, showMoments, id === saved),
  }));
}

/**
 * Titles, the ones you can pick first, each group in catalogue order. `saved` is the title already
 * on your row.
 */
export function titleOptions(
  earned: ReadonlyMap<BadgeId, number>,
  showMoments: boolean,
  saved?: TitleId | null,
): Option<TitleId>[] {
  const all = TITLE_IDS.map((id) => ({
    id,
    label: TITLES[id].label,
    ...lockOf(TITLES[id].unlock, earned, showMoments, id === saved),
  }));
  return [...all.filter((t) => !t.locked), ...all.filter((t) => t.locked)];
}

export type PinOption = {
  badge: BadgeId;
  /** With its tier: "Night owl II". */
  label: string;
  tier: number;
  pinned: boolean;
  /** Why it can't be pinned. Never set on a pinned badge: you can always unpin. */
  locked: string | null;
  /** Pinned, but not on your public row while your moment badges are hidden (ADR 0026). */
  hidden: boolean;
};

/**
 * Only badges you've earned can be pinned, at most three, and moment ones only while shown. A
 * moment badge pinned before you hid them stays pinned and keeps its slot, hidden, until you unpin it.
 */
export function pinOptions(
  earned: ReadonlyMap<BadgeId, number>,
  showMoments: boolean,
  pinned: BadgeId[],
): PinOption[] {
  return BADGE_IDS.filter((badge) => (earned.get(badge) ?? 0) > 0).map((badge) => {
    const tier = earned.get(badge) ?? 1;
    const isPinned = pinned.includes(badge);
    const hiddenMoment = BADGES[badge].moment && !showMoments;
    const locked = isPinned
      ? null
      : hiddenMoment
        ? "Show your moment badges to pin it"
        : pinned.length >= MAX_PINNED_BADGES
          ? "Unpin one to pin another"
          : null;
    return {
      badge,
      label: tierName(badge, tier),
      tier,
      pinned: isPinned,
      locked,
      hidden: isPinned && hiddenMoment,
    };
  });
}

/**
 * The preview: your row among the people around you on this week's board, two either side, or
 * the top two and you when you're not on it (with no rank or time, never made-up ones).
 */
export function previewRows(
  entries: LeaderboardEntry[],
  you: BoardRowEntry,
): { rows: BoardRowEntry[]; youIndex: number } {
  const i = entries.findIndex((e) => e.username === you.username);
  if (i === -1) {
    const top = entries.slice(0, 2);
    return { rows: [...top, you], youIndex: top.length };
  }
  const from = Math.max(0, Math.min(i - 2, entries.length - 5));
  const rows: BoardRowEntry[] = entries.slice(from, from + 5);
  rows[i - from] = { ...entries[i], ...you } as BoardRowEntry;
  return { rows, youIndex: i - from };
}

/**
 * The line under your row on the profile: what others see, from your real choices, and what
 * stays hidden while your moment badges are.
 */
export function describeRow(
  shown: PublicRow,
  chosen: { style: RowStyle; title: TitleId | null; pinnedBadges: BadgeId[] },
): string {
  const parts: string[] = [];
  if (shown.style !== "plain") {
    const unlock = ROW_STYLES[shown.style].unlock;
    parts.push(
      `the ${ROW_STYLES[shown.style].name} style${unlock ? ` (unlocked by ${BADGES[unlock.badge].name})` : ""}`,
    );
  }
  if (shown.title) parts.push(`the title “${TITLES[shown.title].label}”`);
  if (shown.badges.length > 0) {
    parts.push(
      shown.badges.length === 1 ? "one pinned badge" : `${shown.badges.length} pinned badges`,
    );
  }
  const what =
    parts.length === 0
      ? "This is how everyone sees you on the leaderboard: the plain row, for now."
      : `This is how everyone sees you on the leaderboard: ${list(parts)}.`;
  const hidden =
    shown.style !== chosen.style ||
    shown.title !== chosen.title ||
    shown.badges.length !== chosen.pinnedBadges.length;
  return hidden ? `${what} The parts from moment badges stay hidden while those are.` : what;
}

export const list = (parts: string[]) =>
  parts.length <= 1 ? (parts[0] ?? "") : `${parts.slice(0, -1).join(", ")} and ${parts.at(-1)}`;
