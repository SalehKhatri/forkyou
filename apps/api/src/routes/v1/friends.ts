import {
  friendBlockSchema,
  friendLinkResolveSchema,
  friendNotificationsSeenSchema,
  friendRequestSchema,
} from "@forkyou/shared";
import { Hono } from "hono";
import type { AppEnv } from "../../context.js";
import { validate } from "../../lib/validate.js";
import { requireAuth } from "../../middleware/auth.js";
import {
  acceptFriendRequest,
  blockUser,
  createFriendLink,
  deleteFriendLink,
  deleteFriendRequest,
  friendNotifications,
  friendStatus,
  listFriends,
  markAcceptancesSeen,
  removeFriend,
  resolveFriendLink,
  sendFriendRequest,
  unblockUser,
} from "../../services/friends.js";

/**
 * Friends (ADR 0017): your list, requests, your friend link, blocks and missed notifications.
 * Web only: editors have no business with friends, so API keys can't read or change them.
 */
export const friendRoutes = new Hono<AppEnv>()
  .get("/friends", requireAuth("session"), async (c) =>
    c.json(await listFriends(c.var.deps.db, c.var.user)),
  )
  .get("/friends/status/:username", requireAuth("session"), async (c) =>
    c.json(await friendStatus(c.var.deps.db, c.var.user, c.req.param("username"))),
  )
  // What a returning tab missed while its event stream was closed (ADR 0017).
  .get("/friends/notifications", requireAuth("session"), async (c) => {
    c.header("Cache-Control", "private, no-store");
    return c.json(await friendNotifications(c.var.deps.db, c.var.user));
  })
  .post(
    "/friends/notifications/seen",
    requireAuth("session"),
    validate("json", friendNotificationsSeenSchema),
    async (c) => {
      const { db, now } = c.var.deps;
      await markAcceptancesSeen(db, c.var.user, c.req.valid("json").usernames, now());
      return c.body(null, 204);
    },
  )
  .post(
    "/friends/requests",
    requireAuth("session"),
    validate("json", friendRequestSchema),
    async (c) => {
      const { db, now } = c.var.deps;
      const result = await sendFriendRequest(db, c.var.user, c.req.valid("json"), now());
      return c.json(result, result.status === "pending" ? 201 : 200);
    },
  )
  .post("/friends/requests/:username/accept", requireAuth("session"), async (c) => {
    const { db, now } = c.var.deps;
    await acceptFriendRequest(db, c.var.user, c.req.param("username"), now());
    return c.body(null, 204);
  })
  .delete("/friends/requests/:username", requireAuth("session"), async (c) => {
    await deleteFriendRequest(c.var.deps.db, c.var.user, c.req.param("username"));
    return c.body(null, 204);
  })
  // Your friend link, under /me so it can't collide with /friends/:username for someone named
  // "link". The friend endpoints take the token in request bodies, never in a URL. The one URL
  // that carries it is `/auth/github?next=/f/<token>`, when someone signs in from the link.
  .post("/me/friend-link", requireAuth("session"), async (c) => {
    const { db, now } = c.var.deps;
    return c.json(await createFriendLink(db, c.var.user, now()), 201);
  })
  .delete("/me/friend-link", requireAuth("session"), async (c) => {
    await deleteFriendLink(c.var.deps.db, c.var.user);
    return c.body(null, 204);
  })
  .post(
    "/friends/links/resolve",
    requireAuth("session"),
    validate("json", friendLinkResolveSchema),
    async (c) =>
      c.json(await resolveFriendLink(c.var.deps.db, c.var.user, c.req.valid("json").token)),
  )
  .post(
    "/friends/blocks",
    requireAuth("session"),
    validate("json", friendBlockSchema),
    async (c) => {
      const { db, now } = c.var.deps;
      return c.json(await blockUser(db, c.var.user, c.req.valid("json").username, now()));
    },
  )
  .delete("/friends/blocks/:username", requireAuth("session"), async (c) => {
    await unblockUser(c.var.deps.db, c.var.user, c.req.param("username"));
    return c.body(null, 204);
  })
  .delete("/friends/:username", requireAuth("session"), async (c) => {
    await removeFriend(c.var.deps.db, c.var.user, c.req.param("username"));
    return c.body(null, 204);
  });
