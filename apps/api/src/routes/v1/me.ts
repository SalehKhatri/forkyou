import {
  accountDeleteSchema,
  isBadgeId,
  isRowStyle,
  isTitle,
  type MeResponse,
  rowUpdateSchema,
  settingsUpdateSchema,
  welcomeSchema,
} from "@forkyou/shared";
import { eq } from "drizzle-orm";
import { Hono } from "hono";
import { deleteCookie } from "hono/cookie";
import type { AppEnv } from "../../context.js";
import { users } from "../../db/schema.js";
import type { Env } from "../../env.js";
import { AppError, notFound } from "../../lib/errors.js";
import { staffRoleOf } from "../../lib/staff.js";
import { validate } from "../../lib/validate.js";
import { requireAuth, sessionCookieName } from "../../middleware/auth.js";
import { deleteAccount, exportAccount, finishWelcome } from "../../services/account.js";
import { saveRow } from "../../services/row.js";

/** Your row as you chose it; ids the catalogues no longer know read as the defaults. */
const meRow = (u: AppEnv["Variables"]["user"]): MeResponse["row"] => ({
  style: isRowStyle(u.rowStyle) ? u.rowStyle : "plain",
  title: u.title !== null && isTitle(u.title) ? u.title : null,
  pinnedBadges: u.pinnedBadges.filter(isBadgeId),
});

const toMe = (u: AppEnv["Variables"]["user"], env: Env): MeResponse => ({
  id: u.id,
  username: u.username,
  name: u.name,
  displayName: u.displayName,
  welcomed: u.welcomedAt !== null,
  avatarUrl: u.avatarUrl,
  showPresence: u.showPresence,
  showLanguage: u.showLanguage,
  leaderboardHidden: u.leaderboardHiddenAt !== null,
  leaderboardHiddenReason:
    u.leaderboardHiddenAt !== null && u.leaderboardHiddenReasonVisible
      ? u.leaderboardHiddenReason
      : null,
  staffRole: staffRoleOf(u, env),
  showMomentBadges: u.showMomentBadges,
  profilePublic: u.profilePublic,
  presenceLanguage: u.presenceLanguage,
  row: meRow(u),
  timeZone: u.timeZone,
  createdAt: u.createdAt.toISOString(),
});

/**
 * The signed-in user: who you are, your settings and row, and your account's export and deletion.
 * Other `/me/*` routes live with their area: stats and badges in stats.ts, the event stream in
 * events.ts.
 */
export const meRoutes = new Hono<AppEnv>()
  .get("/me", requireAuth("apiKey", "session"), (c) => c.json(toMe(c.var.user, c.var.deps.env)))
  // Web only: an API key (an editor, a script) can't delete the account or download its data.
  .delete("/me", requireAuth("session"), validate("json", accountDeleteSchema), async (c) => {
    const { db, env, leaderboardCache } = c.var.deps;
    if (c.req.valid("json").confirm !== c.var.user.username) {
      throw new AppError(400, "confirmation_mismatch", "Type your username to confirm");
    }
    await deleteAccount(db, c.var.user.id);
    leaderboardCache.clear();
    c.var.deps.profileCache.clear();
    deleteCookie(c, sessionCookieName(env), { path: "/", secure: env.NODE_ENV === "production" });
    return c.body(null, 204);
  })
  .get("/me/export", requireAuth("session"), async (c) => {
    const { db, now } = c.var.deps;
    const at = now();
    const data = await exportAccount(db, c.var.user, toMe(c.var.user, c.var.deps.env), at);
    const filename = `forkyou-${c.var.user.username}-${at.toISOString().slice(0, 10)}.json`;
    c.header("Content-Disposition", `attachment; filename="${filename}"`);
    return c.json(data);
  })
  .patch(
    "/me/settings",
    requireAuth("session"),
    validate("json", settingsUpdateSchema),
    async (c) => {
      const patch = c.req.valid("json");
      const [updated] = await c.var.deps.db
        .update(users)
        .set(patch)
        .where(eq(users.id, c.var.user.id))
        .returning();
      if (!updated) throw notFound("User");
      c.var.deps.leaderboardCache.clear();
      c.var.deps.profileCache.clear();
      return c.json(toMe(updated, c.var.deps.env));
    },
  )
  .post("/me/welcome", requireAuth("session"), validate("json", welcomeSchema), async (c) => {
    const { db, now, signupTally } = c.var.deps;
    await finishWelcome(db, signupTally, c.var.user, c.req.valid("json").heardFrom, now());
    return c.body(null, 204);
  })
  .patch("/me/row", requireAuth("session"), validate("json", rowUpdateSchema), async (c) => {
    const updated = await saveRow(c.var.deps.db, c.var.user, c.req.valid("json"));
    c.var.deps.leaderboardCache.clear();
    c.var.deps.profileCache.clear();
    return c.json(toMe(updated, c.var.deps.env));
  });
