import { apiKeyCreateSchema } from "@forkyou/shared";
import { Hono } from "hono";
import { z } from "zod";
import type { AppEnv } from "../../context.js";
import { notFound } from "../../lib/errors.js";
import { validate } from "../../lib/validate.js";
import { requireAuth } from "../../middleware/auth.js";
import { createApiKey, listApiKeys, revokeApiKey } from "../../services/auth.js";

/** API keys, web only: an API key can never create or see API keys. */
export const keyRoutes = new Hono<AppEnv>()
  .get("/keys", requireAuth("session"), async (c) =>
    c.json(await listApiKeys(c.var.deps.db, c.var.user.id)),
  )
  .post("/keys", requireAuth("session"), validate("json", apiKeyCreateSchema), async (c) => {
    const created = await createApiKey(c.var.deps.db, c.var.user.id, c.req.valid("json").name);
    return c.json(created, 201);
  })
  .delete(
    "/keys/:id",
    requireAuth("session"),
    validate("param", z.object({ id: z.uuid() })),
    async (c) => {
      const ok = await revokeApiKey(c.var.deps.db, c.var.user.id, c.req.valid("param").id);
      if (!ok) throw notFound("API key");
      return c.body(null, 204);
    },
  );
