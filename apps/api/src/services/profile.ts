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
import { bestTiersEarned, dayIn, dayTotals } from "./badges.js";
import { areFriends } from "./friends.js";
import { isOnline } from "./presence.js";
import { countStreaks } from "./stats.js";

/**
 * Profiles (ADR 0030). An account hidden by staff answers exactly like no account at all, so a
 * 404 never says someone was moderated; only its accepted friends get "not available".
 */

/**
 * Null for a public profile too. Signed out it's the same for everyone, so cacheable; `blockedYou`
 * and a staff-hidden account's accepted friends (`unavailable`) get it whatever the switch.
 */
export async function getPrivateProfile(
  db: Db,
  username: string,
  { blockedYou = false, viewer = null }: { blockedYou?: boolean; viewer?: User | null } = {},
): Promise<PrivateProfile | null> {
  const [user] = await db
    .select({
      id: users.id,
      username: users.username,
      displayName: users.displayName,
      avatarUrl: users.avatarUrl,
      profilePublic: users.profilePublic,
      leaderboardHiddenAt: users.leaderboardHiddenAt,
    })
    .from(users)
    .where(usernameIs(username))
    .limit(1);
  if (!user) return null;
  if (user.leaderboardHiddenAt !== null) {
    if (!viewer || !(await areFriends(db, viewer.id, user.id))) return null;
    return { username: user.username, avatarUrl: user.avatarUrl, unavailable: true };
  }
  // What the board already shows of them: their name, as on their row.
  const shown = {
    username: user.username,
    displayName: user.displayName,
    avatarUrl: user.avatarUrl,
  };
  if (blockedYou) return { ...shown, blockedYou: true };
  if (user.profilePublic) return null;
  return shown;
}

/**
 * Only what's already public, plus the streak in their saved time zone (UTC until known). Ranks
 * come from `boards`, so it never disagrees with them; moment badges stay hidden while private.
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
 * One viewer's view of a friend's switched-off profile: never put it in a shared cache. `boards`
 * is called only once the viewer turns out to be a friend, so a 404 costs nothing extra.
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
  const [week, streak, earned] = await Promise.all([
    weekEntry
      ? { totalSeconds: weekEntry.totalSeconds, topLanguage: weekEntry.topLanguage }
      : weekFromSessions(db, user.id, now),
    currentStreak(db, user, now),
    bestTiersEarned(db, user.id),
  ]);

  return {
    username: user.username,
    displayName: user.displayName,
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
    streak,
    ...shownBadges(user, earned),
  };
}

/** In their own saved time zone, UTC until it's known. */
export async function currentStreak(db: Db, user: User, now: Date): Promise<number> {
  const tz = user.timeZone ?? "UTC";
  const active = await dayTotals(db, user.id, tz);
  return countStreaks(
    active.map((d) => d.day),
    dayIn(now, tz),
  ).current;
}

/** What others may see of someone's badges and row: moment ones only while they show them. */
export function shownBadges(
  user: User,
  earned: ReadonlyMap<BadgeId, number>,
): Pick<PublicProfile, "badges" | "row"> {
  const shown = (badge: BadgeId) => user.showMomentBadges || !BADGES[badge].moment;
  return {
    badges: BADGE_IDS.filter((badge) => shown(badge) && earned.has(badge)).map((badge) => ({
      badge,
      tier: earned.get(badge) ?? 0,
    })),
    row: publicRow(user, user.showMomentBadges, earned),
  };
}

async function weekFromSessions(db: Db, userId: string, now: Date): Promise<PublicProfile["week"]> {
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
