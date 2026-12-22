import type { AccountExport, MeResponse } from "@forkyou/shared";
import { asc, eq, sql } from "drizzle-orm";
import type { Db } from "../db/client.js";
import { apiKeys, codingSessions, type User, userBadges, users } from "../db/schema.js";
import { listFriends } from "./friends.js";

/**
 * Deletes a user and everything stored for them: login sessions, API keys, coding sessions, their
 * daily_stats rollup, badges, friendships and blocks, all through `on delete cascade`. Takes the user's ingestion lock so a
 * batch that's being stored finishes first instead of failing halfway.
 */
export async function deleteAccount(db: Db, userId: string): Promise<void> {
  await db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${userId}))`);
    await tx.delete(users).where(eq(users.id, userId));
  });
}

/**
 * Keeps the time zone the user's browser last reported, for the badges' local days (ADR 0026).
 * Writes only when it changed, so the stats page doesn't write on every visit.
 */
export async function saveTimeZone(db: Db, user: User, timeZone: string): Promise<void> {
  if (user.timeZone === timeZone) return;
  await db.update(users).set({ timeZone }).where(eq(users.id, user.id));
}

/**
 * Everything ForkYou stores about a user, for them to download, including the moderation reason
 * even if it isn't shown on their dashboard (ADR 0024), and their friends, friend requests and
 * blocks (ADR 0027). Leaves out secrets: API key and session token hashes.
 */
export async function exportAccount(
  db: Db,
  user: User,
  me: MeResponse,
  now: Date,
): Promise<AccountExport> {
  const [keys, sessions, badges, friends] = await Promise.all([
    db
      .select({
        id: apiKeys.id,
        name: apiKeys.name,
        prefix: apiKeys.keyPrefix,
        lastUsedAt: apiKeys.lastUsedAt,
        createdAt: apiKeys.createdAt,
        revokedAt: apiKeys.revokedAt,
      })
      .from(apiKeys)
      .where(eq(apiKeys.userId, user.id))
      .orderBy(asc(apiKeys.createdAt)),
    db
      .select()
      .from(codingSessions)
      .where(eq(codingSessions.userId, user.id))
      .orderBy(asc(codingSessions.startedAt)),
    db
      .select()
      .from(userBadges)
      .where(eq(userBadges.userId, user.id))
      .orderBy(asc(userBadges.earnedAt), asc(userBadges.badge), asc(userBadges.tier)),
    listFriends(db, user),
  ]);
  const iso = (d: Date | null) => d?.toISOString() ?? null;

  return {
    exportedAt: now.toISOString(),
    user: {
      ...me,
      leaderboardHiddenReason: user.leaderboardHiddenAt ? user.leaderboardHiddenReason : null,
      githubId: user.githubId,
      lastSeenAt: iso(user.lastSeenAt),
      presenceLanguage: user.presenceLanguage,
      presenceEditor: user.presenceEditor,
      timeZone: user.timeZone,
      friendLinkCreatedAt: iso(user.friendLinkCreatedAt),
    },
    badges: badges.map((b) => ({
      badge: b.badge,
      tier: b.tier,
      earnedAt: b.earnedAt.toISOString(),
      seenAt: iso(b.seenAt),
    })),
    apiKeys: keys.map((k) => ({
      ...k,
      lastUsedAt: iso(k.lastUsedAt),
      createdAt: k.createdAt.toISOString(),
      revokedAt: iso(k.revokedAt),
    })),
    sessions: sessions.map((s) => ({
      id: s.id,
      startedAt: s.startedAt.toISOString(),
      endedAt: s.endedAt.toISOString(),
      durationSeconds: s.durationSeconds,
      language: s.language,
      project: s.project,
      editor: s.editor as AccountExport["sessions"][number]["editor"],
      linesAdded: s.linesAdded,
      linesRemoved: s.linesRemoved,
      receivedAt: s.receivedAt.toISOString(),
    })),
    friends: [
      ...friends.friends.map((f) => ({
        username: f.username,
        status: "friends" as const,
        since: f.since,
      })),
      ...friends.incoming.map((f) => ({
        username: f.username,
        status: "incoming" as const,
        since: f.since,
      })),
      ...friends.outgoing.map((f) => ({
        username: f.username,
        status: "outgoing" as const,
        since: f.since,
      })),
    ],
    blocked: friends.blocked.map((b) => ({ username: b.username, since: b.since })),
  };
}
