import {
  auditQuerySchema,
  displayNameResetSchema,
  leaderboardHideSchema,
  reviewDismissSchema,
  staffAppointSchema,
  staffUserQuerySchema,
  staffUserSearchSchema,
} from "@forkyou/shared";
import type { Context } from "hono";
import { Hono } from "hono";
import type { AppEnv } from "../context.js";
import { AppError, notFound } from "../lib/errors.js";
import { isValidTimeZone } from "../lib/time.js";
import { validate } from "../lib/validate.js";
import { requireAuth } from "../middleware/auth.js";
import { requireStaff } from "../middleware/staff.js";
import { getOverview } from "../services/overview.js";
import { getReviewQueue } from "../services/review.js";
import {
  appointStaff,
  dismissReview,
  hideAccount,
  listHiddenAccounts,
  listStaff,
  lookupUser,
  type Refusal,
  readAudit,
  removeStaff,
  resetDisplayName,
  revokeUserKeys,
  searchUsers,
  showAccount,
  signupSourceTotals,
} from "../services/staff.js";

const actor = (c: Context<AppEnv>) => ({ id: c.var.user.id, role: c.var.staffRole });

function refused(refusal: Refusal): never {
  switch (refusal) {
    case "not_found":
      throw notFound("User");
    case "not_staff":
      throw notFound("Staff member");
    case "not_hidden":
      throw notFound("Hidden account");
    case "no_display_name":
      throw notFound("Display name");
    case "outranked":
      throw new AppError(
        403,
        "outranked",
        "You can't act on your own account or on staff ranked at or above you",
      );
  }
}

/**
 * Staff tools (ADR 0024). Mounted at /v1/staff. Browser sessions only: an API key never reaches
 * these, even a super admin's.
 */
export const staffRoutes = new Hono<AppEnv>()
  .use(requireAuth("session"))

  // Every staff member sees the staff at or below their rank; managing stays below.
  .get("/members", requireStaff("viewStaff"), async (c) =>
    c.json(await listStaff(c.var.deps.db, c.var.deps.env, actor(c).role)),
  )
  .put(
    "/members/:username",
    requireStaff("manageStaff"),
    validate("json", staffAppointSchema),
    async (c) => {
      const { db, env, now } = c.var.deps;
      const result = await appointStaff(
        db,
        env,
        actor(c),
        c.req.param("username"),
        c.req.valid("json").role,
        now(),
      );
      if (!result.ok) refused(result.refusal);
      return c.json(result.member);
    },
  )
  .delete("/members/:username", requireStaff("manageStaff"), async (c) => {
    const { db, env, now } = c.var.deps;
    const result = await removeStaff(db, env, actor(c), c.req.param("username"), now());
    if (!result.ok) refused(result.refusal);
    return c.body(null, 204);
  })

  .get("/leaderboard-hidden", requireStaff("review"), async (c) =>
    c.json(await listHiddenAccounts(c.var.deps.db)),
  )
  .put(
    "/users/:username/leaderboard-hidden",
    requireStaff("moderate"),
    validate("json", leaderboardHideSchema),
    async (c) => {
      const { db, env, now, leaderboardCache } = c.var.deps;
      const body = c.req.valid("json");
      const result = await hideAccount(db, env, actor(c), c.req.param("username"), body, now());
      if (!result.ok) refused(result.refusal);
      leaderboardCache.clear();
      c.var.deps.profileCache.clear();
      c.var.deps.reviewQueueCache.clear();
      return c.body(null, 204);
    },
  )
  .delete("/users/:username/leaderboard-hidden", requireStaff("moderate"), async (c) => {
    const { db, env, now, leaderboardCache } = c.var.deps;
    const result = await showAccount(db, env, actor(c), c.req.param("username"), now());
    if (!result.ok) refused(result.refusal);
    leaderboardCache.clear();
    c.var.deps.profileCache.clear();
    return c.body(null, 204);
  })

  .delete(
    "/users/:username/display-name",
    requireStaff("moderate"),
    validate("json", displayNameResetSchema),
    async (c) => {
      const { db, env, now, leaderboardCache, profileCache } = c.var.deps;
      const { reason } = c.req.valid("json");
      const result = await resetDisplayName(
        db,
        env,
        actor(c),
        c.req.param("username"),
        reason,
        now(),
      );
      if (!result.ok) refused(result.refusal);
      leaderboardCache.clear();
      profileCache.clear();
      return c.body(null, 204);
    },
  )
  .get("/signup-sources", requireStaff("review"), async (c) =>
    c.json(await signupSourceTotals(c.var.deps.db, c.var.deps.now())),
  )

  .get("/overview", requireStaff("review"), async (c) => {
    const { db, env, now, overviewCache } = c.var.deps;
    return c.json(await overviewCache.getOrSet("overview", () => getOverview(db, env, now())));
  })

  .get("/review-queue", requireStaff("review"), async (c) => {
    const { db, now, reviewQueueCache } = c.var.deps;
    return c.json(await reviewQueueCache.getOrSet("queue", () => getReviewQueue(db, now())));
  })
  .post(
    "/users/:username/review-dismiss",
    requireStaff("moderate"),
    validate("json", reviewDismissSchema),
    async (c) => {
      const { db, env, now, reviewQueueCache } = c.var.deps;
      const { note } = c.req.valid("json");
      const result = await dismissReview(db, env, actor(c), c.req.param("username"), note, now());
      if (!result.ok) refused(result.refusal);
      reviewQueueCache.clear();
      return c.body(null, 204);
    },
  )

  .get("/users", requireStaff("review"), validate("query", staffUserSearchSchema), async (c) => {
    const { db, env } = c.var.deps;
    return c.json(await searchUsers(db, env, c.req.valid("query")));
  })
  .get(
    "/users/:username",
    requireStaff("review"),
    validate("query", staffUserQuerySchema),
    async (c) => {
      const query = c.req.valid("query");
      if (!isValidTimeZone(query.tz))
        throw new AppError(400, "invalid_request", `Unknown time zone: ${query.tz}`);
      const { db, env, now } = c.var.deps;
      const user = await lookupUser(db, env, c.req.param("username"), query, now());
      if (!user) throw notFound("User");
      return c.json(user);
    },
  )
  .post("/users/:username/revoke-keys", requireStaff("revokeKeys"), async (c) => {
    const { db, env, now } = c.var.deps;
    const result = await revokeUserKeys(db, env, actor(c), c.req.param("username"), now());
    if (!result.ok) refused(result.refusal);
    return c.json({ revoked: result.revoked });
  })

  .get("/audit", requireStaff("readAudit"), validate("query", auditQuerySchema), async (c) => {
    const page = await readAudit(c.var.deps.db, c.req.valid("query"));
    if (!page) throw new AppError(400, "invalid_request", "Unknown audit cursor");
    return c.json(page);
  });
