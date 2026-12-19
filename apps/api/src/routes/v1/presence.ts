import { presenceInputSchema } from "@forkyou/shared";
import { Hono } from "hono";
import type { AppEnv } from "../../context.js";
import { validate } from "../../lib/validate.js";
import { requireAuth } from "../../middleware/auth.js";
import { listOnlineUsers, recordPresence } from "../../services/presence.js";

/** Heartbeats from editor extensions, and the public list of who's coding now. */
export const presenceRoutes = new Hono<AppEnv>()
  .post("/presence", requireAuth("apiKey"), validate("json", presenceInputSchema), async (c) => {
    const { db, now } = c.var.deps;
    await recordPresence(db, c.var.user.id, c.req.valid("json"), now());
    return c.body(null, 204);
  })
  .get("/presence/online", async (c) => {
    const { db, now } = c.var.deps;
    c.header("Cache-Control", "public, max-age=15");
    return c.json(await listOnlineUsers(db, { now: now() }));
  });
