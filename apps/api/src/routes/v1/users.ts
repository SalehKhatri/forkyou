import { Hono } from "hono";
import { z } from "zod";
import type { AppEnv } from "../../context.js";
import { notFound } from "../../lib/errors.js";
import { validate } from "../../lib/validate.js";
import { sessionUser } from "../../middleware/auth.js";
import { blockedByName } from "../../services/friends.js";
import {
  getPrivateProfile,
  getProfileForFriend,
  getPublicProfile,
} from "../../services/profile.js";
import { allBoards } from "./leaderboard.js";

/**
 * Profiles by username: public ones, a friend's switched-off one, and private pages (ADR 0030).
 * An unknown name and an account hidden by staff answer alike on every route here.
 */
export const userRoutes = new Hono<AppEnv>()
  // GitHub usernames are at most 39 characters.
  .get(
    "/users/:username",
    validate("param", z.object({ username: z.string().min(1).max(39) })),
    async (c) => {
      const { username } = c.req.valid("param");
      const { db, profileCache, now } = c.var.deps;
      // The page carries noindex; so does the data behind it, reachable via /api.
      c.header("X-Robots-Tag", "noindex");
      // Someone the owner blocked sees only the private page, saying so: the profile
      // answers them like an unknown name, so the web asks for that page next.
      const viewer = await sessionUser(c);
      if (viewer && (await blockedByName(db, username, viewer.id))) throw notFound("User");
      const profile = await profileCache.getOrSet(username.toLowerCase(), async () =>
        getPublicProfile(db, username, await allBoards(c), now()),
      );
      if (!profile) {
        // A friend sees a switched-off profile anyway. It's their view alone, so it's
        // built outside the shared cache and never cached anywhere.
        const forFriend = viewer
          ? await getProfileForFriend(db, viewer, username, () => allBoards(c), now())
          : null;
        if (!forFriend) throw notFound("User");
        c.header("Cache-Control", "private, no-store");
        return c.json(forFriend);
      }
      // A signed-in answer depends on blocks, so only a signed-out one may be shared.
      c.header("Cache-Control", viewer ? "private, no-store" : "public, max-age=30");
      return c.json(profile);
    },
  )
  .get(
    "/users/:username/private",
    validate("param", z.object({ username: z.string().min(1).max(39) })),
    async (c) => {
      const { db } = c.var.deps;
      const { username } = c.req.valid("param");
      const viewer = await sessionUser(c);
      const blockedYou = viewer ? await blockedByName(db, username, viewer.id) : false;
      const page = await getPrivateProfile(db, username, { blockedYou, viewer });
      c.header("X-Robots-Tag", "noindex");
      // Only a switched-off profile has one (a public one answers 404 too), someone the owner
      // blocked gets it for any profile, and a hidden account's friends get "not available".
      if (!page) throw notFound("User");
      // Only what the board shows (username, display name, avatar): a signed-out answer is the same for everyone and cached like a
      // public profile (not in the server's own cache, so switching the profile off shows at
      // once); a signed-in one depends on blocks and friendship.
      c.header("Cache-Control", viewer ? "private, no-store" : "public, max-age=30");
      return c.json(page);
    },
  );
