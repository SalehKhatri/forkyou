import {
  FRIEND_NOTIFICATIONS_PAGE,
  FRIEND_REQUESTS_PER_DAY,
  type FriendBlockResult,
  type FriendLinkOwner,
  type FriendNotifications,
  type FriendRequest,
  type FriendRequestResult,
  type FriendStatus,
  type FriendsResponse,
} from "@forkyou/shared";
import { and, asc, count, desc, eq, isNull, or, sql } from "drizzle-orm";
import type { Db, Tx } from "../db/client.js";
import { friendBlocks, friendships, type User, users } from "../db/schema.js";
import { usernameIs } from "../db/username.js";
import { generateToken, sha256 } from "../lib/crypto.js";
import { AppError, notFound } from "../lib/errors.js";
import { notifyFriend } from "../lib/events.js";

/**
 * Friends and friend requests (ADR 0028). A friendship is mutual: one person asks, the other
 * accepts. Each pair has at most one row, stored with the smaller id as `user_a`. Sending and
 * blocking take a lock on the pair, so two people asking each other at once end up friends rather
 * than with two requests; accepting, declining and removing are single conditional statements.
 *
 * A block ends anything between two people and stops the blocked one asking again, by name or by
 * friend link, and they're told (`blocked_you`). Your own block is checked before theirs, so their
 * blocking you back never changes what you see.
 *
 * Nothing here tells someone they were declined, cancelled or unfriended, or whether a username
 * exists: an unknown name and an account hidden by staff answer like nothing is there. A hidden
 * account can still be reached by its friend link (the owner's consent) or once there's a request
 * between you. A switched-off profile is reachable by name like a public one.
 */

const ordered = (x: string, y: string): [string, string] => (x < y ? [x, y] : [y, x]);

const lockPair = (tx: Tx, a: string, b: string) =>
  tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`friends:${a}:${b}`}))`);

async function findOther(db: Db | Tx, me: User, username: string): Promise<User | null> {
  const [other] = await db.select().from(users).where(usernameIs(username)).limit(1);
  if (other?.id === me.id) {
    throw new AppError(400, "cannot_friend_self", "You can't be your own friend");
  }
  return other ?? null;
}

const askableByName = (u: User) => u.leaderboardHiddenAt === null;

const blockedYou = (username: string) =>
  new AppError(403, "blocked_you", `${username} has blocked you`);

/** False for an unknown or staff-hidden name, and whenever `viewer` has blocked them too. */
export async function blockedByName(db: Db, username: string, viewer: string): Promise<boolean> {
  const [row] = await db
    .select({ id: friendBlocks.blockerId })
    .from(friendBlocks)
    .innerJoin(users, eq(users.id, friendBlocks.blockerId))
    .where(
      and(
        usernameIs(username),
        eq(friendBlocks.blockedId, viewer),
        isNull(users.leaderboardHiddenAt),
        sql`not exists (select 1 from ${friendBlocks} mine
          where mine.blocker_id = ${viewer} and mine.blocked_id = ${users.id})`,
      ),
    )
    .limit(1);
  return row !== undefined;
}

async function hasBlocked(db: Db | Tx, blocker: string, blocked: string): Promise<boolean> {
  const [row] = await db
    .select({ id: friendBlocks.blockerId })
    .from(friendBlocks)
    .where(and(eq(friendBlocks.blockerId, blocker), eq(friendBlocks.blockedId, blocked)))
    .limit(1);
  return row !== undefined;
}

/**
 * Not locked: a request that read the old link a moment before it was replaced still lands, which
 * is fine, since the owner had just shared that link.
 */
async function linkOwner(db: Db | Tx, token: string): Promise<User | null> {
  const [owner] = await db
    .select()
    .from(users)
    .where(eq(users.friendLinkHash, sha256(token)))
    .limit(1);
  return owner ?? null;
}

async function pairRow(db: Db | Tx, me: string, other: string) {
  const [a, b] = ordered(me, other);
  const [row] = await db
    .select()
    .from(friendships)
    .where(and(eq(friendships.userA, a), eq(friendships.userB, b)));
  return row;
}

/** Per UTC day: the counter resets on the first request of a new day. */
async function countRequest(tx: Tx, me: User, now: Date): Promise<void> {
  const today = now.toISOString().slice(0, 10);
  const [counted] = await tx
    .update(users)
    .set({
      friendRequestsDay: today,
      friendRequestsSent: sql`case when ${users.friendRequestsDay} = ${today}
        then ${users.friendRequestsSent} + 1 else 1 end`,
    })
    .where(
      and(
        eq(users.id, me.id),
        sql`(${users.friendRequestsDay} is distinct from ${today}
          or ${users.friendRequestsSent} < ${FRIEND_REQUESTS_PER_DAY})`,
      ),
    )
    .returning({ id: users.id });
  if (!counted) {
    throw new AppError(
      429,
      "friend_request_limit",
      `You can send ${FRIEND_REQUESTS_PER_DAY} friend requests a day. Try again tomorrow.`,
    );
  }
}

/** Staff-hidden accounts stay in: moderation keeps them off boards, not out of your friends. */
export async function listFriends(db: Db, me: User): Promise<FriendsResponse> {
  const otherId = sql<string>`case when ${friendships.userA} = ${me.id}
    then ${friendships.userB} else ${friendships.userA} end`;
  const rows = await db
    .select({
      username: users.username,
      avatarUrl: users.avatarUrl,
      status: friendships.status,
      requestedBy: friendships.requestedBy,
      createdAt: friendships.createdAt,
      acceptedAt: friendships.acceptedAt,
    })
    .from(friendships)
    .innerJoin(users, eq(users.id, otherId))
    .where(or(eq(friendships.userA, me.id), eq(friendships.userB, me.id)))
    .orderBy(
      desc(sql`coalesce(${friendships.acceptedAt}, ${friendships.createdAt})`),
      asc(users.username),
    );

  const blocked = await db
    .select({ username: users.username, avatarUrl: users.avatarUrl, since: friendBlocks.createdAt })
    .from(friendBlocks)
    .innerJoin(users, eq(users.id, friendBlocks.blockedId))
    .where(eq(friendBlocks.blockerId, me.id))
    .orderBy(desc(friendBlocks.createdAt), asc(users.username));

  const result: FriendsResponse = {
    friends: [],
    incoming: [],
    outgoing: [],
    blocked: blocked.map((b) => ({ ...b, since: b.since.toISOString() })),
    link: me.friendLinkCreatedAt ? { createdAt: me.friendLinkCreatedAt.toISOString() } : null,
  };
  for (const r of rows) {
    const person = {
      username: r.username,
      avatarUrl: r.avatarUrl,
      since: (r.acceptedAt ?? r.createdAt).toISOString(),
    };
    if (r.status === "accepted") result.friends.push(person);
    else if (r.requestedBy === me.id) result.outgoing.push(person);
    else result.incoming.push(person);
  }
  return result;
}

/**
 * If they had already asked you, this accepts theirs instead (`friends`). Asking again while your
 * request waits changes nothing and isn't counted.
 */
export async function sendFriendRequest(
  db: Db,
  me: User,
  target: FriendRequest,
  now: Date,
): Promise<FriendRequestResult> {
  const viaLink = "token" in target;
  const nobody = () => (viaLink ? notFound("Friend link") : notFound("User"));
  return db.transaction(async (tx) => {
    // Looked up inside the transaction, so an account deleted meanwhile is a 404, not a failed
    // insert.
    const other = viaLink
      ? await linkOwner(tx, target.token)
      : await findOther(tx, me, target.username);
    if (!other) throw nobody();
    if (other.id === me.id) {
      throw new AppError(400, "cannot_friend_self", "You can't be your own friend");
    }
    const [a, b] = ordered(me.id, other.id);
    await lockPair(tx, a, b);
    // `for update`: a cancel or decline running now finishes first, and then this sees the row gone
    // instead of acting on a request that no longer exists.
    const [existing] = await tx
      .select()
      .from(friendships)
      .where(and(eq(friendships.userA, a), eq(friendships.userB, b)))
      .for("update");
    if (await hasBlocked(tx, me.id, other.id)) {
      throw new AppError(409, "blocked", `You've blocked ${other.username}. Unblock them first.`);
    }
    // Before their block, so a block never reveals a hidden account.
    if (!existing && !viaLink && !askableByName(other)) throw nobody();
    if (await hasBlocked(tx, other.id, me.id)) throw blockedYou(other.username);

    if (existing?.status === "accepted") {
      throw new AppError(409, "already_friends", `You're already friends with ${other.username}`);
    }
    if (existing?.requestedBy === me.id) return { status: "pending" };
    if (existing) {
      const [accepted] = await tx
        .update(friendships)
        .set({ status: "accepted", acceptedAt: now })
        .where(and(eq(friendships.userA, a), eq(friendships.userB, b)))
        .returning({ a: friendships.userA });
      if (accepted) {
        await notifyFriend(tx, {
          to: other.id,
          type: "friend_accepted",
          username: me.username,
          avatarUrl: me.avatarUrl,
        });
        return { status: "friends" };
      }
    }

    await countRequest(tx, me, now);
    await tx
      .insert(friendships)
      .values({ userA: a, userB: b, requestedBy: me.id, status: "pending", createdAt: now });
    await notifyFriend(tx, {
      to: other.id,
      type: "friend_request",
      username: me.username,
      avatarUrl: me.avatarUrl,
    });
    return { status: "pending" };
  });
}

export async function acceptFriendRequest(
  db: Db,
  me: User,
  username: string,
  now: Date,
): Promise<void> {
  const other = await findOther(db, me, username);
  if (!other) throw notFound("Friend request");
  const [a, b] = ordered(me.id, other.id);
  // One transaction, so the event goes out only if the accept commits.
  await db.transaction(async (tx) => {
    const [accepted] = await tx
      .update(friendships)
      .set({ status: "accepted", acceptedAt: now })
      .where(
        and(
          eq(friendships.userA, a),
          eq(friendships.userB, b),
          eq(friendships.status, "pending"),
          eq(friendships.requestedBy, other.id),
        ),
      )
      .returning({ a: friendships.userA });
    if (!accepted) throw notFound("Friend request");
    await notifyFriend(tx, {
      to: other.id,
      type: "friend_accepted",
      username: me.username,
      avatarUrl: me.avatarUrl,
    });
  });
}

/** Declines the request `username` sent you, or cancels the one you sent them. */
export async function declineOrCancelFriendRequest(
  db: Db,
  me: User,
  username: string,
): Promise<void> {
  const other = await findOther(db, me, username);
  if (!other) throw notFound("Friend request");
  const [a, b] = ordered(me.id, other.id);
  const [deleted] = await db
    .delete(friendships)
    .where(
      and(eq(friendships.userA, a), eq(friendships.userB, b), eq(friendships.status, "pending")),
    )
    .returning({ a: friendships.userA });
  if (!deleted) throw notFound("Friend request");
}

export async function removeFriend(db: Db, me: User, username: string): Promise<void> {
  const other = await findOther(db, me, username);
  if (!other) throw notFound("Friend");
  const [a, b] = ordered(me.id, other.id);
  const [deleted] = await db
    .delete(friendships)
    .where(
      and(eq(friendships.userA, a), eq(friendships.userB, b), eq(friendships.status, "accepted")),
    )
    .returning({ a: friendships.userA });
  if (!deleted) throw notFound("Friend");
}

export async function resolveFriendLink(db: Db, me: User, token: string): Promise<FriendLinkOwner> {
  const owner = await linkOwner(db, token);
  if (!owner) throw notFound("Friend link");
  const person = { username: owner.username, avatarUrl: owner.avatarUrl };
  if (owner.id === me.id) return { ...person, status: "self" };
  if (await hasBlocked(db, me.id, owner.id)) return { ...person, status: "blocked" };
  if (await hasBlocked(db, owner.id, me.id)) return { ...person, status: "blocked_you" };
  const row = await pairRow(db, me.id, owner.id);
  if (!row) return { ...person, status: "none" };
  if (row.status === "accepted") return { ...person, status: "friends" };
  return { ...person, status: row.requestedBy === me.id ? "outgoing" : "incoming" };
}

/** The old link stops working. The token is returned only here: just its hash is stored. */
export async function createFriendLink(db: Db, me: User, now: Date): Promise<{ token: string }> {
  const token = generateToken();
  await db
    .update(users)
    .set({ friendLinkHash: sha256(token), friendLinkCreatedAt: now })
    .where(eq(users.id, me.id));
  return { token };
}

export async function deleteFriendLink(db: Db, me: User): Promise<void> {
  await db
    .update(users)
    .set({ friendLinkHash: null, friendLinkCreatedAt: null })
    .where(eq(users.id, me.id));
}

/**
 * Stores nothing and answers `false` for an unknown name, or a staff-hidden account with nothing
 * between you; `true` once they're blocked. Blocking again changes nothing.
 */
export async function blockUser(
  db: Db,
  me: User,
  username: string,
  now: Date,
): Promise<FriendBlockResult> {
  return db.transaction(async (tx) => {
    const [other] = await tx.select().from(users).where(usernameIs(username)).limit(1);
    if (!other) return { blocked: false };
    if (other.id === me.id)
      throw new AppError(400, "cannot_block_self", "You can't block yourself");
    const [a, b] = ordered(me.id, other.id);
    // The pair lock makes a request racing this block wait, then see the block.
    await lockPair(tx, a, b);
    const ended = await tx
      .delete(friendships)
      .where(and(eq(friendships.userA, a), eq(friendships.userB, b)))
      .returning({ a: friendships.userA });
    const visible =
      ended.length > 0 || askableByName(other) || (await hasBlocked(tx, me.id, other.id));
    if (!visible) return { blocked: false };
    await tx
      .insert(friendBlocks)
      .values({ blockerId: me.id, blockedId: other.id, createdAt: now })
      .onConflictDoNothing();
    return { blocked: true };
  });
}

/** A friendship the block ended doesn't come back: you'd both have to ask again. */
export async function unblockUser(db: Db, me: User, username: string): Promise<void> {
  const [other] = await db.select().from(users).where(usernameIs(username)).limit(1);
  if (!other) return;
  await db
    .delete(friendBlocks)
    .where(and(eq(friendBlocks.blockerId, me.id), eq(friendBlocks.blockedId, other.id)));
}

export async function friendIds(db: Db, me: string): Promise<string[]> {
  const rows = await db
    .select({
      id: sql<string>`case when ${friendships.userA} = ${me}
        then ${friendships.userB} else ${friendships.userA} end`,
    })
    .from(friendships)
    .where(
      and(
        eq(friendships.status, "accepted"),
        or(eq(friendships.userA, me), eq(friendships.userB, me)),
      ),
    );
  return rows.map((r) => r.id);
}

export async function areFriends(db: Db, x: string, y: string): Promise<boolean> {
  const row = await pairRow(db, x, y);
  return row?.status === "accepted";
}

export async function friendStatus(db: Db, me: User, username: string): Promise<FriendStatus> {
  const [other] = await db.select().from(users).where(usernameIs(username)).limit(1);
  if (!other) return { status: "none" };
  if (other.id === me.id) return { status: "self" };
  if (await hasBlocked(db, me.id, other.id)) return { status: "blocked" };
  const row = await pairRow(db, me.id, other.id);
  // A block ends any friendship, so a block on you means no row; a hidden account stays unknown.
  if (!row && askableByName(other) && (await hasBlocked(db, other.id, me.id)))
    return { status: "blocked_you" };
  if (!row) return { status: "none" };
  if (row.status === "accepted") return { status: "friends" };
  return { status: row.requestedBy === me.id ? "outgoing" : "incoming" };
}

/**
 * `accepted` is oldest first and at most as many as one "seen" call takes, so a client marks those
 * and asks again for the rest.
 */
export async function friendNotifications(db: Db, me: User): Promise<FriendNotifications> {
  // Both queries filter on the pair to use its indexes: `requested_by` alone has none.
  const mine = or(eq(friendships.userA, me.id), eq(friendships.userB, me.id));
  const [waiting] = await db
    .select({ n: count() })
    .from(friendships)
    .where(
      and(mine, eq(friendships.status, "pending"), sql`${friendships.requestedBy} <> ${me.id}`),
    );
  const otherId = sql<string>`case when ${friendships.userA} = ${me.id}
    then ${friendships.userB} else ${friendships.userA} end`;
  const accepted = await db
    .select({ username: users.username, avatarUrl: users.avatarUrl })
    .from(friendships)
    .innerJoin(users, eq(users.id, otherId))
    .where(
      and(
        mine,
        eq(friendships.status, "accepted"),
        eq(friendships.requestedBy, me.id),
        isNull(friendships.acceptSeenAt),
      ),
    )
    .orderBy(asc(friendships.acceptedAt), asc(users.username))
    .limit(FRIEND_NOTIFICATIONS_PAGE);
  return { incoming: waiting?.n ?? 0, accepted };
}

/**
 * Only the names given, so an acceptance that arrived after the tab last looked is still shown
 * next time. Names match in any case; ones that aren't an unseen acceptance are ignored.
 */
export async function markAcceptancesSeen(
  db: Db,
  me: User,
  usernames: readonly string[],
  now: Date,
): Promise<void> {
  // One parameter however many names, so the SQL never varies or hits Postgres's parameter cap.
  // Each name is quoted: Postgres reads a bare `null` in an array literal as SQL NULL, and "null"
  // is a valid username. The schema's username pattern means a name never holds a quote or a
  // backslash.
  const names = `{${usernames.map((u) => `"${u.toLowerCase()}"`).join(",")}}`;
  await db
    .update(friendships)
    .set({ acceptSeenAt: now })
    .where(
      and(
        or(eq(friendships.userA, me.id), eq(friendships.userB, me.id)),
        eq(friendships.status, "accepted"),
        eq(friendships.requestedBy, me.id),
        isNull(friendships.acceptSeenAt),
        sql`(case when ${friendships.userA} = ${me.id} then ${friendships.userB}
          else ${friendships.userA} end) in (
          select ${users.id} from ${users} where lower(${users.username}) = any(${names}::text[]))`,
      ),
    );
}
