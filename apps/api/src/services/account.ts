import {
  type AccountExport,
  HEARD_FROM_WINDOW_MS,
  type HeardFrom,
  type MeResponse,
} from "@forkyou/shared";
import { and, asc, eq, isNull, sql } from "drizzle-orm";
import type { Db } from "../db/client.js";
import { apiKeys, codingSessions, type User, userBadges, users } from "../db/schema.js";
import type { SignupTally } from "../lib/signup-tally.js";
import { listFriends } from "./friends.js";

/**
 * Account-wide operations. The export includes the moderation reason even when it isn't shown on
 * the dashboard (ADR 0024).
 */

/**
 * Everything stored for them goes through `on delete cascade`. Takes their ingestion lock so a
 * batch being stored finishes first instead of failing halfway.
 */
export async function deleteAccount(db: Db, userId: string): Promise<void> {
  await db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${userId}))`);
    await tx.delete(users).where(eq(users.id, userId));
  });
}

/** For the badges' local days. Writes only when it changed, so a visit doesn't always write. */
export async function saveTimeZone(db: Db, user: User, timeZone: string): Promise<void> {
  if (user.timeZone === timeZone) return;
  await db.update(users).set({ timeZone }).where(eq(users.id, user.id));
}

/**
 * Marks the welcome step done. Only the request that sets `welcomed_at` from null counts where
 * they heard, and only for a new account, so a second tab or an old account adds nothing.
 */
export async function finishWelcome(
  db: Db,
  tally: SignupTally,
  user: User,
  heardFrom: HeardFrom | undefined,
  now: Date,
): Promise<void> {
  const [first] = await db
    .update(users)
    .set({ welcomedAt: now })
    .where(and(eq(users.id, user.id), isNull(users.welcomedAt)))
    .returning({ createdAt: users.createdAt });
  const isNew = first && now.getTime() - first.createdAt.getTime() < HEARD_FROM_WINDOW_MS;
  if (heardFrom && isNew) await tally.add(db, heardFrom, now);
}

/** Everything stored about a user except secrets: API key and session token hashes. */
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
      friendLinkCreatedAt: null,
      welcomedAt: iso(user.welcomedAt),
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
