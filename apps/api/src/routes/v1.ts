import { Hono } from "hono";
import type { AppEnv } from "../context.js";
import { eventRoutes } from "./v1/events.js";
import { friendRoutes } from "./v1/friends.js";
import { keyRoutes } from "./v1/keys.js";
import { leaderboardRoutes } from "./v1/leaderboard.js";
import { meRoutes } from "./v1/me.js";
import { presenceRoutes } from "./v1/presence.js";
import { sessionRoutes } from "./v1/sessions.js";
import { statsRoutes } from "./v1/stats.js";
import { userRoutes } from "./v1/users.js";

/**
 * Every `/v1` endpoint but staff's, one router per area. Each router uses full paths and adds no
 * middleware beyond its own routes', so the order they're mounted in doesn't matter.
 */
export const v1Routes = new Hono<AppEnv>()
  .route("/", sessionRoutes)
  .route("/", presenceRoutes)
  .route("/", meRoutes)
  .route("/", statsRoutes)
  .route("/", keyRoutes)
  .route("/", friendRoutes)
  .route("/", eventRoutes)
  .route("/", leaderboardRoutes)
  .route("/", userRoutes);
