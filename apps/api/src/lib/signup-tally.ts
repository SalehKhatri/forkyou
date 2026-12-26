import type { HeardFrom } from "@forkyou/shared";
import { sql } from "drizzle-orm";
import type { Db } from "../db/client.js";
import { signupSources } from "../db/schema.js";
import type { Logger } from "./log.js";

/** How many answers wait before they're written together. */
export const SIGNUP_TALLY_BATCH = 5;

/**
 * "Where you heard" answers (ADR 0032), held in memory and written only in batches. Rows written in
 * one statement share a transaction id, so someone reading the database sees a batch, never one
 * answer beside the account it came from. Answers still waiting when the server stops are lost: a
 * smaller batch would undo that promise.
 */
export class SignupTally {
  private waiting: HeardFrom[] = [];

  constructor(
    private readonly log: Logger,
    private readonly batch = SIGNUP_TALLY_BATCH,
  ) {}

  get size(): number {
    return this.waiting.length;
  }

  async add(db: Db, source: HeardFrom, now: Date): Promise<void> {
    this.waiting.push(source);
    if (this.waiting.length < this.batch) return;
    const answers = this.waiting;
    this.waiting = [];
    // The whole batch goes under the month it's written in: a batch split across two months would
    // write a smaller group, down to one answer, on its own.
    const month = `${now.toISOString().slice(0, 7)}-01`;
    const counts = new Map<HeardFrom, number>();
    for (const a of answers) counts.set(a, (counts.get(a) ?? 0) + 1);
    try {
      await db
        .insert(signupSources)
        .values([...counts].map(([source, count]) => ({ month, source, count })))
        .onConflictDoUpdate({
          target: [signupSources.month, signupSources.source],
          set: { count: sql`${signupSources.count} + excluded.count` },
        });
    } catch (error) {
      // Put them back for the next batch: a passing database error shouldn't fail someone's
      // welcome step, or lose the answers.
      this.waiting.unshift(...answers);
      // Only a code: the database's own message carries the query's values, which are the answers.
      const e = error as { cause?: { code?: string }; code?: string };
      const code = e.cause?.code ?? e.code;
      this.log.error("signup tally write failed", new Error(code ?? "unknown"), {
        waiting: this.waiting.length,
      });
    }
  }
}
