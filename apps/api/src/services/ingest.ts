import { type IngestResult, LIMITS, type RejectionReason, type Session } from "@forkyou/shared";
import { and, eq, gt, inArray, lt, sql } from "drizzle-orm";
import type { Db } from "../db/client.js";
import { codingSessions } from "../db/schema.js";
import { days, seconds } from "../lib/time.js";
import { addToDailyStats } from "./rollups.js";

const EDGE_TOUCH_TOLERANCE_MS = seconds(2);

type Interval = { id: string; start: number; end: number };

const overlaps = (a: Interval, b: Interval) =>
  a.start < b.end - EDGE_TOUCH_TOLERANCE_MS && b.start < a.end - EDGE_TOUCH_TOLERANCE_MS;

/**
 * Idempotent per session id; a user's sessions never overlap, even across concurrent batches.
 * Rejected ids are reported so clients drop them; `daily_stats` always equals the sessions' sum.
 */
export async function ingestSessions(
  db: Db,
  userId: string,
  sessions: Session[],
  now: Date = new Date(),
): Promise<IngestResult> {
  return db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${userId}))`);

    const rejected: IngestResult["rejected"] = [];
    const reject = (id: string, reason: RejectionReason) => rejected.push({ id, reason });

    // Duplicates first: a retried session must never be "rejected".
    const ids = sessions.map((s) => s.id);
    const existing = await tx
      .select({ id: codingSessions.id })
      .from(codingSessions)
      .where(inArray(codingSessions.id, ids));
    const existingIds = new Set(existing.map((r) => r.id));
    const seen = new Set<string>();
    let duplicates = 0;

    const nowMs = now.getTime();
    const candidates: (Interval & { session: Session })[] = [];
    for (const session of sessions) {
      if (existingIds.has(session.id) || seen.has(session.id)) {
        duplicates++;
        continue;
      }
      seen.add(session.id);
      const start = Date.parse(session.startedAt);
      const end = start + seconds(session.durationSeconds);
      if (end > nowMs + seconds(LIMITS.clockSkewSeconds)) reject(session.id, "future_start");
      else if (start < nowMs - days(LIMITS.maxSessionAgeDays)) reject(session.id, "too_old");
      else candidates.push({ id: session.id, start, end, session });
    }

    // Within the batch, the earlier of two overlapping sessions wins.
    candidates.sort((a, b) => a.start - b.start);
    const inBatch: typeof candidates = [];
    for (const c of candidates) {
      const prev = inBatch.at(-1);
      if (prev && overlaps(prev, c)) reject(c.id, "overlaps_in_batch");
      else inBatch.push(c);
    }

    let accepted = inBatch;
    const first = inBatch[0];
    const last = inBatch.at(-1);
    if (first && last) {
      const stored = await tx
        .select({
          id: codingSessions.id,
          start: codingSessions.startedAt,
          end: codingSessions.endedAt,
        })
        .from(codingSessions)
        .where(
          and(
            eq(codingSessions.userId, userId),
            lt(codingSessions.startedAt, new Date(last.end)),
            gt(codingSessions.endedAt, new Date(first.start)),
          ),
        );
      const storedIntervals = stored.map((s) => ({
        id: s.id,
        start: s.start.getTime(),
        end: s.end.getTime(),
      }));
      accepted = inBatch.filter((c) => {
        const clash = storedIntervals.some((s) => overlaps(s, c));
        if (clash) reject(c.id, "overlaps_existing");
        return !clash;
      });
    }

    // ON CONFLICT covers an id stored by another user (ids are global).
    let inserted = 0;
    if (accepted.length > 0) {
      const rows = await tx
        .insert(codingSessions)
        .values(
          accepted.map(({ session, start, end }) => ({
            id: session.id,
            userId,
            startedAt: new Date(start),
            endedAt: new Date(end),
            durationSeconds: session.durationSeconds,
            language: session.language,
            project: session.project ?? null,
            editor: session.editor,
            linesAdded: session.linesAdded,
            linesRemoved: session.linesRemoved,
          })),
        )
        .onConflictDoNothing({ target: codingSessions.id })
        .returning({
          startedAt: codingSessions.startedAt,
          language: codingSessions.language,
          durationSeconds: codingSessions.durationSeconds,
        });
      inserted = rows.length;
      await addToDailyStats(tx, userId, rows);
    }

    return {
      accepted: inserted,
      duplicates: duplicates + (accepted.length - inserted),
      rejected,
    };
  });
}
