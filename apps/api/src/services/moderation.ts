import { asc, isNotNull } from "drizzle-orm";
import type { Db, Tx } from "../db/client.js";
import { users } from "../db/schema.js";
import { usernameIs } from "../db/username.js";

/**
 * Hiding accounts from the public leaderboard (ADR 0024). The owner keeps their dashboard, stats
 * and uploads, and sees that they're hidden. Hiding and showing return false if no user has that
 * name.
 */

/**
 * Takes effect when the leaderboard cache next refreshes (under a minute). The reason is always in
 * their export; with `showReason` it's also on their dashboard.
 */
export async function hideFromLeaderboard(
  db: Db | Tx,
  username: string,
  reason: string,
  now: Date = new Date(),
  { showReason = false }: { showReason?: boolean } = {},
): Promise<boolean> {
  const rows = await db
    .update(users)
    .set({
      leaderboardHiddenAt: now,
      leaderboardHiddenReason: reason,
      leaderboardHiddenReasonVisible: showReason,
    })
    .where(usernameIs(username))
    .returning({ id: users.id });
  return rows.length > 0;
}

export async function showOnLeaderboard(db: Db | Tx, username: string): Promise<boolean> {
  const rows = await db
    .update(users)
    .set({
      leaderboardHiddenAt: null,
      leaderboardHiddenReason: null,
      leaderboardHiddenReasonVisible: false,
    })
    .where(usernameIs(username))
    .returning({ id: users.id });
  return rows.length > 0;
}

export async function listHiddenFromLeaderboard(
  db: Db,
): Promise<
  { username: string; hiddenAt: Date | null; reason: string | null; reasonVisible: boolean }[]
> {
  return db
    .select({
      username: users.username,
      hiddenAt: users.leaderboardHiddenAt,
      reason: users.leaderboardHiddenReason,
      reasonVisible: users.leaderboardHiddenReasonVisible,
    })
    .from(users)
    .where(isNotNull(users.leaderboardHiddenAt))
    .orderBy(asc(users.leaderboardHiddenAt));
}
