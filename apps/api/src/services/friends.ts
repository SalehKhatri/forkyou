import {
  FRIEND_REQUESTS_PER_DAY,
  type FriendRequestResult,
  type FriendsResponse,
} from "@forkyou/shared";
import { and, asc, desc, eq, or, sql } from "drizzle-orm";
import type { Db, Tx } from "../db/client.js";
import { friendships, type User, users } from "../db/schema.js";
import { usernameIs } from "../db/username.js";
import { AppError, notFound } from "../lib/errors.js";

/**
 * Friends and friend requests (ADR 0017). A friendship is mutual: one person asks, the other
 * accepts. Each pair has at most one row, stored with the smaller id as `user_a`. Sending takes a
 * lock on the pair, so two people asking each other at once end up friends rather than with two
 * requests; accepting, declining and removing are single conditional statements.
 */

/** The pair's two ids in the order they're stored. */
const ordered = (x: string, y: string): [string, string] => (x < y ? [x, y] : [y, x]);

/** Serialises every change to one pair, whichever of the two makes it. */
const lockPair = (tx: Tx, a: string, b: string) =>
  tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`friends:${a}:${b}`}))`);

/**
 * The other person, by username in any case, or null if there's no such account. Callers answer a
 * null with the same 404 they give when there's nothing between you, so these endpoints never
 * say whether a username exists.
 */
async function findOther(db: Db | Tx, me: User, username: string): Promise<User | null> {
  const [other] = await db.select().from(users).where(usernameIs(username)).limit(1);
  if (other?.id === me.id) {
    throw new AppError(400, "cannot_friend_self", "You can't be your own friend");
  }
  return other ?? null;
}

/**
 * Whether a request by username can reach them. An account with its profile off, or hidden by
 * staff, answers exactly like a username that doesn't exist (ADR 0012), so asking for one by name
 * mustn't tell you it's there. Those people can still ask you, or be asked through a friend link.
 */
const askableByName = (u: User) => u.profilePublic && u.leaderboardHiddenAt === null;

/**
 * Counts one request against today's FRIEND_REQUESTS_PER_DAY (a UTC day), or refuses with 429 once
 * it's used up. The counter resets on the first request of a new day.
 */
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

/**
 * Your friends and the requests waiting on either side, newest first. Hidden accounts stay in the
 * list (ADR 0017): moderation keeps them off boards, not out of your friends.
 */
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

  const result: FriendsResponse = { friends: [], incoming: [], outgoing: [] };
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
 * Asks `username` to be your friend. If they had already asked you, this accepts theirs instead
 * (`friends`). Asking again while your request waits changes nothing and isn't counted. Refuses
 * with 404 for an unknown account (or one whose profile is off or hidden, which looks the same),
 * 400 for yourself, 409 if you're already friends, and 429 past FRIEND_REQUESTS_PER_DAY.
 */
export async function sendFriendRequest(
  db: Db,
  me: User,
  username: string,
  now: Date,
): Promise<FriendRequestResult> {
  return db.transaction(async (tx) => {
    // Looked up inside the transaction, so an account deleted meanwhile is a 404, not a failed
    // insert.
    const other = await findOther(tx, me, username);
    if (!other) throw notFound("User");
    const [a, b] = ordered(me.id, other.id);
    await lockPair(tx, a, b);
    // `for update`: a cancel or decline running now finishes first, and then this sees the row gone
    // instead of acting on a request that no longer exists.
    const [existing] = await tx
      .select()
      .from(friendships)
      .where(and(eq(friendships.userA, a), eq(friendships.userB, b)))
      .for("update");
    // With nothing between you yet, someone whose profile is off or hidden looks like an unknown
    // name. Once they've asked you, their name is already in your list, so asking back works.
    if (!existing && !askableByName(other)) throw notFound("User");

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
      // The row is locked above, so this always accepts; the check only guards against a future
      // change to how the row is read.
      if (accepted) return { status: "friends" };
    }

    await countRequest(tx, me, now);
    await tx
      .insert(friendships)
      .values({ userA: a, userB: b, requestedBy: me.id, status: "pending", createdAt: now });
    return { status: "pending" };
  });
}

/** Accepts the request `username` sent you; 404 if there isn't one waiting. */
export async function acceptFriendRequest(
  db: Db,
  me: User,
  username: string,
  now: Date,
): Promise<void> {
  const other = await findOther(db, me, username);
  if (!other) throw notFound("Friend request");
  const [a, b] = ordered(me.id, other.id);
  const [accepted] = await db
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
}

/**
 * Declines the request `username` sent you, or cancels the one you sent them. Quiet either way
 * (ADR 0017): the row goes, and nobody is told. 404 if no request is waiting between you.
 */
export async function deleteFriendRequest(db: Db, me: User, username: string): Promise<void> {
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

/** Ends a friendship, from either side, quietly. 404 if you aren't friends. */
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
