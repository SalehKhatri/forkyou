import { sql } from "drizzle-orm";
import { Hono } from "hono";
import type { AppEnv } from "../context.js";

const API_DOCS = "https://github.com/SalehKhatri/forkyou/blob/main/docs/api.md";

export const healthRoutes = new Hono<AppEnv>()
  .get("/", (c) => c.json({ name: "ForkYou API", docs: API_DOCS }))
  // Uncached: the check is one `select 1`, and a cached "ok" would hide an outage.
  .get("/health", async (c) => {
    try {
      await c.var.deps.db.execute(sql`select 1`);
      return c.json({ status: "ok" });
    } catch {
      return c.json({ status: "degraded", db: "unreachable" }, 503);
    }
  });
