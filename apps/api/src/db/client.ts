import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema.js";

/**
 * `onQuery` is called once for each statement sent; the query-budget tests count with it
 * (`test/query-budgets.test.ts`). Leave it out in production: it turns on postgres.js's debug hook.
 */
export function createDb(url: string, { onQuery }: { onQuery?: () => void } = {}) {
  const client = postgres(url, {
    max: 10,
    onnotice: () => {},
    ...(onQuery && { debug: () => onQuery() }),
  });
  const db = drizzle(client, { schema, casing: "snake_case" });
  return {
    db,
    /**
     * Calls `onMessage` with each payload sent on `channel` (`LISTEN`). postgres.js keeps one
     * dedicated connection for it, outside the pool, and reconnects it if it drops.
     */
    listen: (channel: string, onMessage: (payload: string) => void) =>
      client.listen(channel, onMessage),
    close: () => client.end({ timeout: 5 }),
  };
}

export type Db = ReturnType<typeof createDb>["db"];
/** A transaction from `db.transaction()`. Functions that accept `Db | Tx` can run inside one. */
export type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];
