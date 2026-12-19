import { Hono } from "hono";
import { z } from "zod";
import type { AppEnv } from "../../context.js";
import { notFound } from "../../lib/errors.js";
import { validate } from "../../lib/validate.js";
import { sessionUser } from "../../middleware/auth.js";
import {
  getPrivateProfile,
  getProfileForFriend,
  getPublicProfile,
} from "../../services/profile.js";
import { allBoards } from "./leaderboard.js";

/** Profiles by username: public ones, a friend's switched-off one, and private pages. */
export const userRoutes = new Hono<AppEnv>()
  // GitHub usernames are at most 39 characters.
  .get(
    "/users/:username",
    validate("param", z.object({ username: z.string().min(1).max(39) })),
    async (c) => {
      const { username } = c.req.valid("param");
      const { db, profileCache, now } = c.var.deps;
      const profile = await profileCache.getOrSet(username.toLowerCase(), async () =>
        getPublicProfile(db, username, await allBoards(c), now()),
      );
      // The page carries noindex (ADR 0012); so does the data behind it, reachable via /api.
      c.header("X-Robots-Tag", "noindex");
      if (!profile) {
        // A friend sees a switched-off profile anyway (ADR 0017). It's their view alone, so it's
        // built outside the shared cache and never cached anywhere.
        const viewer = await sessionUser(c);
        const forFriend = viewer
          ? await getProfileForFriend(db, viewer, username, () => allBoards(c), now())
          : null;
        // Unknown, switched off and hidden by staff all answer alike (ADR 0012).
        if (!forFriend) throw notFound("User");
        c.header("Cache-Control", "private, no-store");
        return c.json(forFriend);
      }
      c.header("Cache-Control", "public, max-age=30");
      return c.json(profile);
    },
  )
  .get(
    "/users/:username/private",
    validate("param", z.object({ username: z.string().min(1).max(39) })),
    async (c) => {
      const { db } = c.var.deps;
      const page = await getPrivateProfile(db, c.req.valid("param").username);
      c.header("X-Robots-Tag", "noindex");
      // Unknown, public and hidden by staff all answer alike; only a switched-off profile has one.
      if (!page) throw notFound("User");
      // The same for everyone, and only a username and avatar: cached like a public profile, but
      // not in the server's own cache, so switching the profile off shows it at once.
      c.header("Cache-Control", "public, max-age=30");
      return c.json(page);
    },
  );
