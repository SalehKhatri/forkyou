import {
  friendBlockSchema,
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
  declineOrCancelFriendRequest,
  friendNotifications,
  friendStatus,
  listFriends,
  markAcceptancesSeen,
  removeFriend,
  sendFriendRequest,
  unblockUser,
} from "../../services/friends.js";

/**
 * Friends (ADR 0030): your list, requests, blocks and missed notifications.
 * Web only: editors have no business with friends, so API keys can't read or change them.
 */
export const friendRoutes = new Hono<AppEnv>()
  .get("/friends", requireAuth("session"), async (c) =>
    c.json(await listFriends(c.var.deps.db, c.var.user)),
  )
  .get("/friends/status/:username", requireAuth("session"), async (c) =>
    c.json(await friendStatus(c.var.deps.db, c.var.user, c.req.param("username"))),
  )
  // What a returning tab missed while its event stream was closed.
  .get("/friends/notifications", requireAuth("session"), async (c) =>
    c.json(await friendNotifications(c.var.deps.db, c.var.user)),
  )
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
    await declineOrCancelFriendRequest(c.var.deps.db, c.var.user, c.req.param("username"));
    return c.body(null, 204);
  })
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
