import {
  LEADERBOARD_RANGES,
  type LeaderboardRange,
  type LeaderboardResponse,
  leaderboardQuerySchema,
} from "@forkyou/shared";
import { type Context, Hono } from "hono";
import type { AppEnv } from "../../context.js";
import { validate } from "../../lib/validate.js";
import { requireAuth } from "../../middleware/auth.js";
import { friendIds } from "../../services/friends.js";
import { getFriendsBoard, getLeaderboard } from "../../services/leaderboard.js";

/** A board from the shared cache, as everyone sees it: the profile's ranks come from here too. */
const cachedBoard = (c: Context<AppEnv>, range: LeaderboardRange): Promise<LeaderboardResponse> => {
  const { db, leaderboardCache, now } = c.var.deps;
  return leaderboardCache.getOrSet(range, () =>
    getLeaderboard(db, range, now()),
  ) as Promise<LeaderboardResponse>;
};

/** All three boards from the shared cache, by range: a profile's ranks come from these. */
export async function allBoards(
  c: Context<AppEnv>,
): Promise<Record<LeaderboardRange, LeaderboardResponse>> {
  const boards = await Promise.all(LEADERBOARD_RANGES.map((range) => cachedBoard(c, range)));
  return Object.fromEntries(LEADERBOARD_RANGES.map((range, i) => [range, boards[i]])) as Record<
    LeaderboardRange,
    LeaderboardResponse
  >;
}

/** The public board, and your friends board. */
export const leaderboardRoutes = new Hono<AppEnv>()
  .get("/leaderboard", validate("query", leaderboardQuerySchema), async (c) => {
    const { range } = c.req.valid("query");
    c.header("Cache-Control", "public, max-age=30");
    return c.json(await cachedBoard(c, range));
  })
  // Per user, so never cached: it's computed from daily_stats for you and your friends only.
  .get(
    "/leaderboard/friends",
    requireAuth("session"),
    validate("query", leaderboardQuerySchema),
    async (c) => {
      const { db, now } = c.var.deps;
      const friends = await friendIds(db, c.var.user.id);
      const board = await getFriendsBoard(
        db,
        c.var.user.id,
        friends,
        c.req.valid("query").range,
        now(),
      );
      c.header("Cache-Control", "private, no-store");
      return c.json(board);
    },
  );
