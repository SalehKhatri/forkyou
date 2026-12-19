import { badgesSeenSchema, statsQuerySchema, todayQuerySchema } from "@forkyou/shared";
import { Hono } from "hono";
import type { AppEnv } from "../../context.js";
import { AppError } from "../../lib/errors.js";
import { isValidTimeZone } from "../../lib/time.js";
import { validate } from "../../lib/validate.js";
import { requireAuth } from "../../middleware/auth.js";
import { saveTimeZone } from "../../services/account.js";
import { getMyBadges, markBadgesSeen } from "../../services/badges.js";
import { getRankStandings } from "../../services/rank-badges.js";
import { getTodaySeconds, getUserStats } from "../../services/stats.js";

/** Your own numbers: today's time, your stats over a range, and your badges. */
export const statsRoutes = new Hono<AppEnv>()
  .get(
    "/me/today",
    requireAuth("apiKey", "session"),
    validate("query", todayQuerySchema),
    async (c) => {
      const { tz } = c.req.valid("query");
      if (!isValidTimeZone(tz))
        throw new AppError(400, "invalid_request", `Unknown time zone: ${tz}`);
      const { db, now } = c.var.deps;
      return c.json(await getTodaySeconds(db, c.var.user.id, tz, now()));
    },
  )
  .get(
    "/me/stats",
    requireAuth("apiKey", "session"),
    validate("query", statsQuerySchema),
    async (c) => {
      const query = c.req.valid("query");
      if (!isValidTimeZone(query.tz))
        throw new AppError(400, "invalid_request", `Unknown time zone: ${query.tz}`);
      const { db, now } = c.var.deps;
      // Only a zone the client sent, never the "UTC" default, becomes your badges' local time.
      if (c.req.query("tz") !== undefined) await saveTimeZone(db, c.var.user, query.tz);
      return c.json(await getUserStats(db, c.var.user.id, query, now()));
    },
  )
  .get("/me/badges", requireAuth("apiKey", "session"), async (c) => {
    const { db, rankCache, log, now } = c.var.deps;
    const at = now();
    const standings = await getRankStandings(rankCache, db, log, at);
    return c.json(await getMyBadges(db, c.var.user.id, standings, at));
  })
  .post(
    "/me/badges/seen",
    requireAuth("session"),
    validate("json", badgesSeenSchema),
    async (c) => {
      const { db, now } = c.var.deps;
      await markBadgesSeen(db, c.var.user.id, c.req.valid("json").tiers, now());
      return c.body(null, 204);
    },
  );
