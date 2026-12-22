import {
  BADGE_IDS,
  BADGES,
  type BadgeId,
  LEADERBOARD_RANGES,
  type LeaderboardRange,
  type LeaderboardResponse,
  type PrivateProfile,
  type PublicProfile,
  publicRow,
} from "@forkyou/shared";
import { sql } from "drizzle-orm";
import type { Db } from "../db/client.js";
import { type User, users } from "../db/schema.js";
import { usernameIs } from "../db/username.js";
import { days } from "../lib/time.js";
import { dayIn, dayTotals, earnedSoFar } from "./badges.js";
import { areFriends } from "./friends.js";
import { isOnline } from "./presence.js";
import { countStreaks } from "./stats.js";

/**
 * The private page of a switched-off profile (ADR 0027): username and avatar, nothing else. Null
 * for no account by that name, a public profile (show that instead), or an account hidden by staff,
 * which answers exactly like no account at all. The same for everyone, so it may be cached.
 * `blockedYou` gives the page to someone the owner blocked whatever the switch, marked so.
 */
export async function getPrivateProfile(
  db: Db,
  username: string,
  { blockedYou = false }: { blockedYou?: boolean } = {},
): Promise<PrivateProfile | null> {
  const [user] = await db
    .select({
      username: users.username,
      avatarUrl: users.avatarUrl,
      profilePublic: users.profilePublic,
      leaderboardHiddenAt: users.leaderboardHiddenAt,
    })
    .from(users)
    .where(usernameIs(username))
    .limit(1);
  if (!user || user.leaderboardHiddenAt !== null) return null;
  if (blockedYou) return { username: user.username, avatarUrl: user.avatarUrl, blockedYou: true };
  if (user.profilePublic) return null;
  return { username: user.username, avatarUrl: user.avatarUrl };
}

/**
 * Someone's public profile (ADR 0027), or null when there's no page to show: no account by that
 * name in any case, the profile switched off (its private page is `getPrivateProfile`), or the
 * account hidden from the board (ADR 0024), so a 404 never says someone was moderated.
 *
 * Guarantees:
 * - Only what's already public, plus the current streak: never projects, days, hours, lines,
 *   editors, or the name or email from GitHub.
 * - Ranks are the entries of `boards`, the boards everyone sees, so a profile never disagrees
 *   with them. This week's time comes from the week's board when they're on it, and otherwise from
 *   their sessions over the same window.
 * - The streak counts local days in their saved time zone, UTC until it's known: the days their
 *   streak badges count, whoever is looking.
 * - Badges and the row hide anything from a moment badge while they keep those private.
 */
export async function getPublicProfile(
  db: Db,
  username: string,
  boards: Record<LeaderboardRange, LeaderboardResponse>,
  now: Date,
): Promise<PublicProfile | null> {
  const [user] = await db.select().from(users).where(usernameIs(username)).limit(1);
  if (!user?.profilePublic || user.leaderboardHiddenAt !== null) return null;
  return buildProfile(db, user, boards, now);
}

/**
 * The same profile for `viewer` when `username` has switched theirs off and they're friends
 * (ADR 0027): friends see it anyway, and nobody else does. Null otherwise, including for an
 * account hidden by staff, which stays hidden from friends too. It's one person's view, so the
 * caller must never put it in a shared cache. `boards` is a loader, called only once the viewer
 * turns out to be a friend, so a 404 costs nothing extra.
 */
export async function getProfileForFriend(
  db: Db,
  viewer: User,
  username: string,
  boards: () => Promise<Record<LeaderboardRange, LeaderboardResponse>>,
  now: Date,
): Promise<PublicProfile | null> {
  const [user] = await db.select().from(users).where(usernameIs(username)).limit(1);
  if (!user || user.profilePublic || user.leaderboardHiddenAt !== null) return null;
  if (!(await areFriends(db, viewer.id, user.id))) return null;
  return buildProfile(db, user, await boards(), now);
}

/** Checks no visibility: callers first decide the profile may be shown to this caller. */
async function buildProfile(
  db: Db,
  user: User,
  boards: Record<LeaderboardRange, LeaderboardResponse>,
  now: Date,
): Promise<PublicProfile> {
  const onBoard = LEADERBOARD_RANGES.flatMap((range) => {
    const entry = boards[range].entries.find((e) => e.username === user.username);
    return entry ? [{ range, entry }] : [];
  });
  const weekEntry = onBoard.find((b) => b.range === "week")?.entry;
  const tz = user.timeZone ?? "UTC";
  const [week, active, earned] = await Promise.all([
    weekEntry
      ? { totalSeconds: weekEntry.totalSeconds, topLanguage: weekEntry.topLanguage }
      : lastWeek(db, user.id, now),
    dayTotals(db, user.id, tz),
    earnedSoFar(db, user.id),
  ]);
  const shown = (badge: BadgeId) => user.showMomentBadges || !BADGES[badge].moment;

  return {
    username: user.username,
    avatarUrl: user.avatarUrl,
    boards: onBoard.map(({ range, entry }) => ({
      range,
      rank: entry.rank,
      totalSeconds: entry.totalSeconds,
      ...(entry.previousRank !== undefined && { previousRank: entry.previousRank }),
    })),
    week,
    codingNow: isOnline(user, now)
      ? { language: user.showLanguage ? user.presenceLanguage : null }
      : null,
    streak: countStreaks(
      active.map((d) => d.day),
      dayIn(now, tz),
    ).current,
    badges: BADGE_IDS.filter((badge) => shown(badge) && earned.has(badge)).map((badge) => ({
      badge,
      tier: earned.get(badge) ?? 0,
    })),
    row: publicRow(user, user.showMomentBadges, earned),
  };
}

/** Time and top language over the week's board window, for someone who isn't on that board. */
async function lastWeek(db: Db, userId: string, now: Date): Promise<PublicProfile["week"]> {
  const since = new Date(now.getTime() - days(7));
  const rows = await db.execute<{ language: string; seconds: number }>(sql`
    select language, sum(duration_seconds)::int as seconds
    from coding_sessions
    where user_id = ${userId}
      and started_at >= ${since.toISOString()}::timestamptz
      and started_at < ${now.toISOString()}::timestamptz
    group by language
    order by seconds desc, language`);
  return {
    totalSeconds: rows.reduce((sum, r) => sum + r.seconds, 0),
    topLanguage: rows[0]?.language ?? null,
  };
}
