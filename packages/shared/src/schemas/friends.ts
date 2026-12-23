import { z } from "zod";
import { FRIEND_NOTIFICATIONS_PAGE } from "../constants.js";

/**
 * Where sign-in may send you back to (`/api/auth/github?next=…`): a friend link's page
 * (`/f/<token>`), a profile (`/u/<username>`) or the friends board
 * (`/leaderboard?range=week&board=friends`), so following one signed out doesn't lose it. Only
 * these exact shapes, never anything else, so `next` can't be used to send people to another site.
 */
export const signInReturnSchema = z
  .string()
  .regex(
    /^\/(?:f\/[A-Za-z0-9_-]{20,100}|u\/[A-Za-z0-9-]{1,39}|leaderboard\?range=(?:day|week|month)&board=friends)$/,
  );

const friendLinkToken = z.string().min(20).max(100);

/**
 * `POST /v1/friends/requests`: ask someone to be your friend, by their username or with the token
 * from their friend link. A link reaches its owner even when their profile is off.
 */
export const friendRequestSchema = z.union([
  z.object({ username: z.string().trim().min(1).max(39) }),
  z.object({ token: friendLinkToken }),
]);
export type FriendRequest = z.infer<typeof friendRequestSchema>;

/** `POST /v1/me/friend-link`: your new friend link's token. Shown once; only its hash is kept. */
export const friendLinkCreatedSchema = z.object({ token: z.string() });
export type FriendLinkCreated = z.infer<typeof friendLinkCreatedSchema>;

/** `POST /v1/friends/links/resolve`: whose link this is, for the page a friend link opens. */
export const friendLinkResolveSchema = z.object({ token: friendLinkToken });
export type FriendLinkResolve = z.infer<typeof friendLinkResolveSchema>;

export const friendLinkOwnerSchema = z.object({
  username: z.string(),
  avatarUrl: z.string().nullable(),
  /**
   * How you're connected already: `self` when it's your own link, `blocked` if you blocked them,
   * `blocked_you` if they blocked you.
   */
  status: z.enum(["none", "outgoing", "incoming", "friends", "self", "blocked", "blocked_you"]),
});
export type FriendLinkOwner = z.infer<typeof friendLinkOwnerSchema>;

/** `POST /v1/friends/blocks`: block someone, by username. */
export const friendBlockSchema = z.object({ username: z.string().trim().min(1).max(39) });
export type FriendBlock = z.infer<typeof friendBlockSchema>;

/**
 * `POST /v1/friends/blocks`: whether they're blocked now; `false` for an unknown name and for
 * someone hidden by staff with nothing between you. A switched-off profile can still be blocked.
 */
export const friendBlockResultSchema = z.object({ blocked: z.boolean() });
export type FriendBlockResult = z.infer<typeof friendBlockResultSchema>;

/** Someone in your friends list, or on either end of a request. */
const friendPersonSchema = z.object({
  username: z.string(),
  avatarUrl: z.string().nullable(),
  /** When you became friends, or when the request was sent. */
  since: z.iso.datetime(),
});

/** `GET /v1/friends`: your friends and the requests waiting on either side, newest first. */
export const friendsResponseSchema = z.object({
  friends: z.array(friendPersonSchema),
  /** Requests others sent you, for you to accept or decline. */
  incoming: z.array(friendPersonSchema),
  /** Requests you sent that haven't been answered. */
  outgoing: z.array(friendPersonSchema),
  /** People you've blocked; `since` is when. */
  blocked: z.array(friendPersonSchema).default([]),
  /** Your friend link, if it's on: only when you made it, since the link itself is shown once. */
  link: z.object({ createdAt: z.iso.datetime() }).nullable().default(null),
});
export type FriendsResponse = z.infer<typeof friendsResponseSchema>;

/**
 * `POST /v1/friends/requests`: `pending` once your request is waiting for them, `friends` if they
 * had already asked you, so your request accepted theirs.
 */
export const friendRequestResultSchema = z.object({ status: z.enum(["pending", "friends"]) });
export type FriendRequestResult = z.infer<typeof friendRequestResultSchema>;

/**
 * `GET /v1/friends/status/:username`: how you're connected to someone, for their profile's "Add
 * friend" button. `none` for anyone you have nothing with, an unknown name included.
 */
export const friendStatusSchema = z.object({
  status: z.enum(["none", "outgoing", "incoming", "friends", "blocked", "blocked_you", "self"]),
});
export type FriendStatus = z.infer<typeof friendStatusSchema>;

/**
 * The data of each event on `GET /v1/me/events` (Server-Sent Events). The event's name is what
 * happened (`friend_request`, `friend_accepted`); this says who, with their avatar.
 */
export const friendEventDataSchema = z.object({
  username: z.string(),
  avatarUrl: z.string().nullable().default(null),
});
export type FriendEventData = z.infer<typeof friendEventDataSchema>;

/**
 * `GET /v1/friends/notifications`: what a returning tab missed. How many requests wait for you,
 * and who accepted yours since you last saw it (`POST /v1/friends/notifications/seen` clears them).
 */
export const friendNotificationsSchema = z.object({
  incoming: z.number().int().min(0),
  accepted: z.array(z.object({ username: z.string(), avatarUrl: z.string().nullable() })),
});
export type FriendNotifications = z.infer<typeof friendNotificationsSchema>;

/**
 * `POST /v1/friends/notifications/seen`: the acceptances the web showed, by username. Only those
 * are marked seen, so one that arrived after the tab last looked is never lost.
 */
export const friendNotificationsSeenSchema = z.object({
  usernames: z
    .array(z.string().regex(/^[A-Za-z0-9-]{1,39}$/, "Not a username"))
    .min(1)
    .max(FRIEND_NOTIFICATIONS_PAGE),
});
export type FriendNotificationsSeen = z.infer<typeof friendNotificationsSeenSchema>;
