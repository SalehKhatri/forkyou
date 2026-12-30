import {
  type AppointableStaffRole,
  type AuditPage,
  HEARD_FROM,
  type HeardFrom,
  type HiddenAccount,
  type LeaderboardHide,
  type SignupSources,
  STAFF_ROLES,
  type StaffMember,
  type StaffRole,
  type StaffUser,
  type StaffUserListItem,
  type StaffUserSearch,
  type StatsQuery,
} from "@forkyou/shared";
import { and, asc, desc, eq, inArray, isNotNull, isNull, lt, or, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import type { Db, Tx } from "../db/client.js";
import { adminActions, apiKeys, signupSources, type User, users } from "../db/schema.js";
import { likeEscape, usernameIs } from "../db/username.js";
import type { Env } from "../env.js";
import { outranks, seesStaff, staffRoleOf } from "../lib/staff.js";
import { days } from "../lib/time.js";
import { bestTiersEarned } from "./badges.js";
import { hideFromLeaderboard, listHiddenFromLeaderboard, showOnLeaderboard } from "./moderation.js";
import { currentStreak, shownBadges } from "./profile.js";
import { getUserStats } from "./stats.js";

/**
 * Staff tools (ADR 0024). Every action locks its target, refuses one the actor doesn't outrank, and
 * records itself in `admin_actions` in the same transaction. Looking isn't acting: any staff
 * member may search and look up any account.
 */

export type Actor = { id: string; role: StaffRole };

export type Refusal = "not_found" | "outranked" | "not_staff" | "not_hidden" | "no_display_name";

type Outcome = { ok: true } | { ok: false; refusal: Refusal };

async function lockTargetIfOutranked(
  tx: Tx,
  env: Env,
  actor: Actor,
  username: string,
): Promise<{ ok: true; target: User } | { ok: false; refusal: Refusal }> {
  const [target] = await tx.select().from(users).where(usernameIs(username)).for("update");
  if (!target) return { ok: false, refusal: "not_found" };
  if (!outranks(actor.role, staffRoleOf(target, env))) return { ok: false, refusal: "outranked" };
  return { ok: true, target };
}

const toMember = (u: User, env: Env): StaffMember => ({
  username: u.username,
  avatarUrl: u.avatarUrl,
  role: staffRoleOf(u, env) ?? "moderator",
});

/**
 * Usernames starting with `q` (any case) first, then ones containing it, each most recently seen
 * first. Without `q`, the most recently seen accounts.
 */
export async function searchUsers(
  db: Db,
  env: Env,
  { q, limit }: StaffUserSearch,
): Promise<StaffUserListItem[]> {
  const needle = likeEscape(q.toLowerCase());
  const name = sql`lower(${users.username})`;
  const rows = await db
    .select()
    .from(users)
    .where(q ? sql`${name} like ${`%${needle}%`}` : undefined)
    .orderBy(
      ...(q ? [sql`${name} like ${`${needle}%`} desc`] : []),
      sql`${users.lastSeenAt} desc nulls last`,
      asc(users.username),
    )
    .limit(limit);
  return rows.map((u) => ({
    username: u.username,
    avatarUrl: u.avatarUrl,
    staffRole: staffRoleOf(u, env),
    hidden: u.leaderboardHiddenAt !== null,
    lastSeenAt: u.lastSeenAt?.toISOString() ?? null,
  }));
}

/** Everyone ranked at or below `viewer`, most trusted first. */
export async function listStaff(db: Db, env: Env, viewer: StaffRole): Promise<StaffMember[]> {
  const rows = await db
    .select()
    .from(users)
    .where(
      or(
        isNotNull(users.staffRole),
        env.SUPER_ADMIN_GITHUB_IDS.length > 0
          ? inArray(users.githubId, env.SUPER_ADMIN_GITHUB_IDS)
          : undefined,
      ),
    )
    .orderBy(asc(users.username));
  return rows
    .map((u) => toMember(u, env))
    .filter((m) => seesStaff(viewer, m.role))
    .sort((a, b) => STAFF_ROLES.indexOf(b.role) - STAFF_ROLES.indexOf(a.role));
}

/**
 * A super admin's role can't be changed here. Setting the role someone already has records nothing.
 */
export async function appointStaff(
  db: Db,
  env: Env,
  actor: Actor,
  username: string,
  role: AppointableStaffRole,
  now: Date,
): Promise<{ ok: true; member: StaffMember } | { ok: false; refusal: Refusal }> {
  return db.transaction(async (tx) => {
    const locked = await lockTargetIfOutranked(tx, env, actor, username);
    if (!locked.ok) return locked;
    const { target } = locked;
    if (target.staffRole === role) return { ok: true, member: toMember(target, env) };

    const [updated] = await tx
      .update(users)
      .set({ staffRole: role })
      .where(eq(users.id, target.id))
      .returning();
    await tx.insert(adminActions).values({
      createdAt: now,
      actorId: actor.id,
      targetId: target.id,
      action: "staff.appoint",
      details: { role, previousRole: target.staffRole },
    });
    return { ok: true, member: toMember(updated ?? target, env) };
  });
}

/** Super admins can't be removed here. */
export async function removeStaff(
  db: Db,
  env: Env,
  actor: Actor,
  username: string,
  now: Date,
): Promise<Outcome> {
  return db.transaction(async (tx) => {
    const locked = await lockTargetIfOutranked(tx, env, actor, username);
    if (!locked.ok) return locked;
    const { target } = locked;
    if (staffRoleOf(target, env) === null) return { ok: false, refusal: "not_staff" };

    await tx.update(users).set({ staffRole: null }).where(eq(users.id, target.id));
    await tx.insert(adminActions).values({
      createdAt: now,
      actorId: actor.id,
      targetId: target.id,
      action: "staff.remove",
      details: { previousRole: target.staffRole },
    });
    return { ok: true };
  });
}

/** Hiding an already hidden account replaces the reason. */
export async function hideAccount(
  db: Db,
  env: Env,
  actor: Actor,
  username: string,
  { reason, showReason }: LeaderboardHide,
  now: Date,
): Promise<Outcome> {
  return db.transaction(async (tx) => {
    const locked = await lockTargetIfOutranked(tx, env, actor, username);
    if (!locked.ok) return locked;
    await hideFromLeaderboard(tx, locked.target.username, reason, now, { showReason });
    await tx.insert(adminActions).values({
      createdAt: now,
      actorId: actor.id,
      targetId: locked.target.id,
      action: "leaderboard.hide",
      details: { reason, showReason },
    });
    return { ok: true };
  });
}

export async function showAccount(
  db: Db,
  env: Env,
  actor: Actor,
  username: string,
  now: Date,
): Promise<Outcome> {
  return db.transaction(async (tx) => {
    const locked = await lockTargetIfOutranked(tx, env, actor, username);
    if (!locked.ok) return locked;
    if (locked.target.leaderboardHiddenAt === null) return { ok: false, refusal: "not_hidden" };
    await showOnLeaderboard(tx, locked.target.username);
    await tx.insert(adminActions).values({
      createdAt: now,
      actorId: actor.id,
      targetId: locked.target.id,
      action: "leaderboard.show",
      details: { previousReason: locked.target.leaderboardHiddenReason },
    });
    return { ok: true };
  });
}

/** Clears a display name. The reason is recorded; the name itself isn't kept. */
export async function resetDisplayName(
  db: Db,
  env: Env,
  actor: Actor,
  username: string,
  reason: string,
  now: Date,
): Promise<Outcome> {
  return db.transaction(async (tx) => {
    const locked = await lockTargetIfOutranked(tx, env, actor, username);
    if (!locked.ok) return locked;
    if (locked.target.displayName === null) return { ok: false, refusal: "no_display_name" };
    await tx.update(users).set({ displayName: null }).where(eq(users.id, locked.target.id));
    await tx.insert(adminActions).values({
      createdAt: now,
      actorId: actor.id,
      targetId: locked.target.id,
      action: "display_name.reset",
      details: { reason },
    });
    return { ok: true };
  });
}

/**
 * Finished months only, so watching can't show a batch arrive; counts rounded down to a multiple of
 * 5, since batches of five would let a hidden count be worked out from the others.
 */
export async function signupSourceTotals(db: Db, now: Date): Promise<SignupSources> {
  const thisMonth = `${now.toISOString().slice(0, 7)}-01`;
  const rows = await db
    .select()
    .from(signupSources)
    .where(lt(signupSources.month, thisMonth))
    .orderBy(desc(signupSources.month), asc(signupSources.source));
  const months: SignupSources["months"] = [];
  for (const r of rows) {
    // A source no longer offered stays in the table but isn't one the contract knows.
    if (!(HEARD_FROM as readonly string[]).includes(r.source)) continue;
    const month = r.month.slice(0, 7);
    let last = months.at(-1);
    if (last?.month !== month) {
      last = { month, counts: {} };
      months.push(last);
    }
    const rounded = r.count - (r.count % 5);
    last.counts[r.source as HeardFrom] = rounded === 0 ? null : rounded;
  }
  return { months };
}

export async function listHiddenAccounts(db: Db): Promise<HiddenAccount[]> {
  const rows = await listHiddenFromLeaderboard(db);
  return rows.map((r) => ({
    ...r,
    hiddenAt: (r.hiddenAt ?? new Date(0)).toISOString(),
  }));
}

const actors = alias(users, "actors");
const targets = alias(users, "targets");

// Cursor: "<created_at ISO>~<id>". Both parts, because several entries can share a timestamp.
// Audit rows get `created_at` from the app clock (millisecond precision), so the ISO string
// round-trips exactly; a database-generated microsecond timestamp wouldn't.
const encodeCursor = (createdAt: Date, id: string) => `${createdAt.toISOString()}~${id}`;
function decodeCursor(cursor: string): { createdAt: Date; id: string } | null {
  const [iso, id] = cursor.split("~");
  const createdAt = new Date(iso ?? "");
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
  return id && uuid.test(id) && !Number.isNaN(createdAt.getTime()) ? { createdAt, id } : null;
}

/** Newest first, older than the `before` cursor. Null for a malformed cursor. */
export async function readAudit(
  db: Db,
  { before, limit }: { before?: string; limit: number },
): Promise<AuditPage | null> {
  const cursor = before === undefined ? undefined : decodeCursor(before);
  if (cursor === null) return null;
  const rows = await db
    .select({
      id: adminActions.id,
      action: adminActions.action,
      actor: actors.username,
      target: targets.username,
      details: adminActions.details,
      createdAt: adminActions.createdAt,
    })
    .from(adminActions)
    .leftJoin(actors, eq(actors.id, adminActions.actorId))
    .leftJoin(targets, eq(targets.id, adminActions.targetId))
    .where(
      cursor === undefined
        ? undefined
        : sql`(${adminActions.createdAt}, ${adminActions.id}) < (${cursor.createdAt.toISOString()}::timestamptz, ${cursor.id}::uuid)`,
    )
    .orderBy(desc(adminActions.createdAt), desc(adminActions.id))
    .limit(limit + 1);
  const page = rows.slice(0, limit);
  const last = page.at(-1);
  return {
    entries: page.map((r) => ({ ...r, createdAt: r.createdAt.toISOString() })),
    next: rows.length > limit && last ? encodeCursor(last.createdAt, last.id) : null,
  };
}

const iso = (d: Date | null) => d?.toISOString() ?? null;

/**
 * Leaves out project names (private to their owner), API keys and tokens. Null for an unknown
 * username.
 */
export async function lookupUser(
  db: Db,
  env: Env,
  username: string,
  { range, tz }: Pick<StatsQuery, "range" | "tz">,
  now: Date,
): Promise<StaffUser | null> {
  const [user] = await db.select().from(users).where(usernameIs(username));
  if (!user) return null;

  const window = (n: number) => new Date(now.getTime() - days(n)).toISOString();
  const [[keys], [recent], stats, earned, streak] = await Promise.all([
    db
      .select({
        active: sql<number>`count(*)::int`,
        lastUsedAt: sql<Date | string | null>`max(${apiKeys.lastUsedAt})`,
      })
      .from(apiKeys)
      .where(and(eq(apiKeys.userId, user.id), isNull(apiKeys.revokedAt))),
    db.execute<{ day: number; week: number; month: number }>(sql`
      select coalesce(sum(duration_seconds) filter (where started_at >= ${window(1)}::timestamptz), 0)::int as day,
             coalesce(sum(duration_seconds) filter (where started_at >= ${window(7)}::timestamptz), 0)::int as week,
             coalesce(sum(duration_seconds), 0)::int as month
      from coding_sessions
      where user_id = ${user.id} and started_at >= ${window(30)}::timestamptz`),
    getUserStats(db, user.id, { range, tz }, now),
    bestTiersEarned(db, user.id),
    currentStreak(db, user, now),
  ]);

  return {
    username: user.username,
    name: user.name,
    displayName: user.displayName,
    avatarUrl: user.avatarUrl,
    createdAt: user.createdAt.toISOString(),
    lastSeenAt: iso(user.lastSeenAt),
    staffRole: staffRoleOf(user, env),
    leaderboard: {
      hidden: user.leaderboardHiddenAt !== null,
      hiddenAt: iso(user.leaderboardHiddenAt),
      reason: user.leaderboardHiddenReason,
      reasonVisible: user.leaderboardHiddenReasonVisible,
    },
    apiKeys: {
      active: keys?.active ?? 0,
      // A raw max() isn't mapped by Drizzle, so normalise whatever the driver returns.
      lastUsedAt: keys?.lastUsedAt ? new Date(keys.lastUsedAt).toISOString() : null,
    },
    recent: recent ?? { day: 0, week: 0, month: 0 },
    stats: { ...stats, projects: [] },
    streak,
    ...shownBadges(user, earned),
  };
}

/**
 * Their editors stop uploading until they create a new key; nothing else changes. An account with
 * no active keys records nothing.
 */
export async function revokeUserKeys(
  db: Db,
  env: Env,
  actor: Actor,
  username: string,
  now: Date,
): Promise<{ ok: true; revoked: number } | { ok: false; refusal: Refusal }> {
  return db.transaction(async (tx) => {
    const locked = await lockTargetIfOutranked(tx, env, actor, username);
    if (!locked.ok) return locked;
    const revoked = await tx
      .update(apiKeys)
      .set({ revokedAt: now })
      .where(and(eq(apiKeys.userId, locked.target.id), isNull(apiKeys.revokedAt)))
      .returning({ id: apiKeys.id });
    if (revoked.length > 0) {
      await tx.insert(adminActions).values({
        createdAt: now,
        actorId: actor.id,
        targetId: locked.target.id,
        action: "keys.revoke",
        details: { count: revoked.length },
      });
    }
    return { ok: true, revoked: revoked.length };
  });
}

/** Its current flags leave the review queue; new evidence brings it back (`getReviewQueue`). */
export async function dismissReview(
  db: Db,
  env: Env,
  actor: Actor,
  username: string,
  note: string | undefined,
  now: Date,
): Promise<Outcome> {
  return db.transaction(async (tx) => {
    const locked = await lockTargetIfOutranked(tx, env, actor, username);
    if (!locked.ok) return locked;
    await tx.insert(adminActions).values({
      createdAt: now,
      actorId: actor.id,
      targetId: locked.target.id,
      action: "review.dismiss",
      details: note ? { note } : {},
    });
    return { ok: true };
  });
}
