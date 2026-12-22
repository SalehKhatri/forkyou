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
 * Friends and friend requests (ADR 0017). A friendship is mutual: one person asks, the other
 * accepts. Each pair has at most one row, stored with the smaller id as `user_a`. Sending takes a
 * lock on the pair, so two people asking each other at once end up friends rather than with two
 * requests; accepting, declining and removing are single conditional statements.
 *
 * A block ends anything between two people and stops the blocked one asking again, by name or by
 * friend link, and it tells them so (`blocked_you`, ADR 0027). Nothing here tells someone they were
 * declined, or whether a username exists or was hidden by staff: those answer like nothing is
 * there.
 */

/** The pair's two ids in the order they're stored. */
const ordered = (x: string, y: string): [string, string] => (x < y ? [x, y] : [y, x]);

/** Serialises sending and blocking for one pair, whichever of the two does it. */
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
 * Whether a request or block by username can reach them. An account hidden by staff answers exactly
 * like a username that doesn't exist (ADR 0007), so naming one mustn't tell you it's there; they
 * can still ask you, or be asked through a friend link. A switched-off profile shows a private page
 * to everyone (ADR 0019), so it's reachable by name like a public one.
 */
const askableByName = (u: User) => u.leaderboardHiddenAt === null;

/** The answer to someone `username` blocked, wherever they'd act (ADR 0027): they're told. */
const blockedYou = (username: string) =>
  new AppError(403, "blocked_you", `${username} has blocked you`);

/**
 * Whether the account named `username` has blocked `viewer`, for its profile and private page
 * (ADR 0027). False for an unknown name, for a staff-hidden account (which must look unknown even
 * to someone it blocked), and whenever `viewer` blocked them too: your own block comes first and
 * never hides them from you, so their blocking you back changes nothing you see. One query.
 */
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

/** Whether `blocker` has blocked `blocked`. */
async function hasBlocked(db: Db | Tx, blocker: string, blocked: string): Promise<boolean> {
  const [row] = await db
    .select({ id: friendBlocks.blockerId })
    .from(friendBlocks)
    .where(and(eq(friendBlocks.blockerId, blocker), eq(friendBlocks.blockedId, blocked)))
    .limit(1);
  return row !== undefined;
}

/**
 * The owner of a friend link, found by the token's hash; null for an unknown or replaced link. Not
 * locked: a request that read the old link a moment before it was replaced still lands, which is
 * fine, since the owner had just shared that link.
 */
async function linkOwner(db: Db | Tx, token: string): Promise<User | null> {
  const [owner] = await db
    .select()
    .from(users)
    .where(eq(users.friendLinkHash, sha256(token)))
    .limit(1);
  return owner ?? null;
}

/** The pair's row, if any, for `me` and `other`. */
async function pairRow(db: Db | Tx, me: string, other: string) {
  const [a, b] = ordered(me, other);
  const [row] = await db
    .select()
    .from(friendships)
    .where(and(eq(friendships.userA, a), eq(friendships.userB, b)));
  return row;
}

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
 * Asks someone to be your friend, by username or with their friend link's token. If they had
 * already asked you, this accepts theirs instead (`friends`). Asking again while your request
 * waits changes nothing and isn't counted.
 *
 * Refuses with 404 when there's nobody to ask: an unknown name or link, or, by name, someone hidden
 * by staff (a link is its owner's consent, so it reaches them anyway), even if they blocked you.
 * A switched-off profile is reached by name like a public one (ADR 0027). Also 403 `blocked_you`
 * when they blocked you, 400 for yourself, 409 if you're already friends or you've blocked them,
 * and 429 past FRIEND_REQUESTS_PER_DAY.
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
    // Your own block first: you know you blocked them, so it reveals nothing, and checking it
    // before theirs means their blocking you back never changes what you see.
    if (await hasBlocked(tx, me.id, other.id)) {
      throw new AppError(409, "blocked", `You've blocked ${other.username}. Unblock them first.`);
    }
    // With nothing between you yet, someone hidden by staff looks like an unknown name. Once
    // they've asked you, their name is already in your list, so asking back works. Checked before
    // their block, so a block never reveals a hidden account.
    if (!existing && !viaLink && !askableByName(other)) throw nobody();
    // Someone who blocked you says so (ADR 0027).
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
      // The row is locked above, so this always accepts; the check only guards against a future
      // change to how the row is read.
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

/**
 * Accepts the request `username` sent you, and tells them live (ADR 0017); 404 if there isn't one
 * waiting.
 */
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

/**
 * Whose friend link this is, and how you're connected already, for the page a link opens:
 * `blocked` if you've blocked them, `blocked_you` if they blocked you (ADR 0027). 404 for an
 * unknown or replaced link. Your own block is checked first, as when sending.
 */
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

/**
 * Makes you a new friend link, replacing the old one, which stops working. Returns the token once:
 * only its SHA-256 is stored (ADR 0017), like every other token.
 */
export async function createFriendLink(db: Db, me: User, now: Date): Promise<{ token: string }> {
  const token = generateToken();
  await db
    .update(users)
    .set({ friendLinkHash: sha256(token), friendLinkCreatedAt: now })
    .where(eq(users.id, me.id));
  return { token };
}

/** Turns your friend link off. Doing it with no link changes nothing. */
export async function deleteFriendLink(db: Db, me: User): Promise<void> {
  await db
    .update(users)
    .set({ friendLinkHash: null, friendLinkCreatedAt: null })
    .where(eq(users.id, me.id));
}

/**
 * Blocks `username`: ends any friendship or request between you, and stops them asking you again,
 * by name or by link. They're told when they next act: their requests answer `403 blocked_you` and
 * your profile says so (ADR 0027). Blocking again changes nothing.
 *
 * It only stores a block on someone you can already see: a public profile or a switched-off one's
 * private page (ADR 0019), anyone with a request or friendship with you, or someone you've blocked
 * already. For an unknown name, or someone hidden by staff with nothing between you, it stores
 * nothing and answers `false`, the same either way, so neither the answer nor your blocked list
 * can tell you whether such an account exists (ADR 0007). `true` once they're blocked.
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

/** Unblocks `username`. Nothing comes back: you'd both have to ask again. Unknown names are OK. */
export async function unblockUser(db: Db, me: User, username: string): Promise<void> {
  const [other] = await db.select().from(users).where(usernameIs(username)).limit(1);
  if (!other) return;
  await db
    .delete(friendBlocks)
    .where(and(eq(friendBlocks.blockerId, me.id), eq(friendBlocks.blockedId, other.id)));
}

/** The ids of `me`'s friends: accepted friendships only, never pending requests. */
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

/** Whether two people are friends (an accepted friendship, not a request). */
export async function areFriends(db: Db, x: string, y: string): Promise<boolean> {
  const row = await pairRow(db, x, y);
  return row?.status === "accepted";
}

/**
 * How you're connected to `username`, for their profile's "Add friend" button. Answers `none` for
 * anyone you have nothing with, unknown names and staff-hidden accounts included, so it never says
 * whether an account exists. Your own block shows as `blocked`; theirs on you as `blocked_you`
 * (ADR 0027).
 */
export async function friendStatus(db: Db, me: User, username: string): Promise<FriendStatus> {
  const [other] = await db.select().from(users).where(usernameIs(username)).limit(1);
  if (!other) return { status: "none" };
  if (other.id === me.id) return { status: "self" };
  if (await hasBlocked(db, me.id, other.id)) return { status: "blocked" };
  const row = await pairRow(db, me.id, other.id);
  // A block ends any friendship, so a block on you means no row. A hidden account stays unknown.
  if (!row && askableByName(other) && (await hasBlocked(db, other.id, me.id)))
    return { status: "blocked_you" };
  if (!row) return { status: "none" };
  if (row.status === "accepted") return { status: "friends" };
  return { status: row.requestedBy === me.id ? "outgoing" : "incoming" };
}

/**
 * What a returning tab missed (ADR 0017): how many requests wait for `me`, and who accepted
 * `me`'s requests since `me` last saw it, oldest first and at most `FRIEND_NOTIFICATIONS_PAGE`:
 * as many as one "seen" call takes, so a client marks those and asks again for the rest. Both
 * read through the indexes on the pair (`user_a`, and `user_b`): `requested_by` alone has none.
 */
export async function friendNotifications(db: Db, me: User): Promise<FriendNotifications> {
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
 * Marks the acceptances of `me`'s requests by `usernames` as seen: the ones the web showed. Only
 * those, so an acceptance that arrived after the tab last looked is still shown next time.
 * Usernames match in any case; ones that aren't an unseen acceptance are ignored.
 */
export async function markAcceptancesSeen(
  db: Db,
  me: User,
  usernames: readonly string[],
  now: Date,
): Promise<void> {
  // One parameter however many names (AGENTS.md → API). Each name is quoted: Postgres reads a
  // bare `null` in an array literal as SQL NULL, and "null" is a valid username. The schema's
  // username pattern means a name never holds a quote or a backslash.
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
