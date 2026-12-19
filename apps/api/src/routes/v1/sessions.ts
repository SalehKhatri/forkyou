import { type IngestResult, type Session, sessionBatchSchema } from "@forkyou/shared";
import { type Context, Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import type { AppEnv } from "../../context.js";
import { errorBody } from "../../lib/errors.js";
import { validate } from "../../lib/validate.js";
import { requireAuth } from "../../middleware/auth.js";
import { awardBadgesForUpload } from "../../services/badges.js";
import { ingestSessions } from "../../services/ingest.js";

/**
 * Awards the badges an upload earned, once its sessions are stored (ADR 0014). Never fails the
 * upload: a missed check is caught by the next upload or by `db:award-badges`. Returns how many
 * tiers were earned, for the log.
 */
async function awardAfterUpload(
  c: Context<AppEnv>,
  sessions: Session[],
  result: IngestResult,
  at: Date,
): Promise<number> {
  if (result.accepted === 0) return 0;
  const rejected = new Set(result.rejected.map((r) => r.id));
  const stored = sessions
    .filter((s) => !rejected.has(s.id))
    .map((s) => ({ startedAt: new Date(s.startedAt), durationSeconds: s.durationSeconds }));
  try {
    return (await awardBadgesForUpload(c.var.deps.db, c.var.user.id, stored, at)).length;
  } catch (error) {
    c.var.deps.log.error("badge award failed", error, { requestId: c.get("requestId") });
    return 0;
  }
}

/** Ingestion from editor extensions. */
export const sessionRoutes = new Hono<AppEnv>().post(
  "/sessions",
  bodyLimit({
    maxSize: 512 * 1024,
    onError: (c) => c.json(errorBody("payload_too_large", "Request body exceeds 512 KB"), 413),
  }),
  requireAuth("apiKey"),
  validate("json", sessionBatchSchema),
  async (c) => {
    const { db, now } = c.var.deps;
    const { sessions } = c.req.valid("json");
    const at = now();
    const result = await ingestSessions(db, c.var.user.id, sessions, at);
    const badges = await awardAfterUpload(c, sessions, result, at);
    // Counts only: a spike in one rejection reason points at a client bug or a cheating attempt.
    const rejected: Record<string, number> = {};
    for (const { reason } of result.rejected) rejected[reason] = (rejected[reason] ?? 0) + 1;
    c.var.deps.log.info("ingest", {
      accepted: result.accepted,
      duplicates: result.duplicates,
      rejected,
      badges,
      requestId: c.get("requestId"),
    });
    return c.json(result);
  },
);
