import type { FriendEventType } from "@forkyou/shared";
import { sql } from "drizzle-orm";
import type { Db, Tx } from "../db/client.js";
import type { Logger } from "./log.js";

/**
 * Live friend notifications (ADR 0027): Postgres `NOTIFY` wakes each API server, and the server
 * passes the event to that user's open streams (`GET /v1/me/events`). Postgres does the fan-out
 * between servers, so several of them work without a message broker (ADR 0023).
 */

/** The channel every API server listens on. */
export const FRIEND_EVENTS = "friend_events";

/** What goes through Postgres: who it's for, what happened, and who did it (as their profile shows). */
export type FriendEvent = {
  to: string;
  type: FriendEventType;
  username: string;
  avatarUrl: string | null;
};

type Send = (event: FriendEvent) => void;
type Stream = { send: Send; close: () => void };

/**
 * Sends `event` once the surrounding transaction commits (that's how `pg_notify` works inside
 * one), so nobody hears of a request that was rolled back.
 */
export async function notifyFriend(tx: Db | Tx, event: FriendEvent): Promise<void> {
  await tx.execute(sql`select pg_notify(${FRIEND_EVENTS}, ${JSON.stringify(event)})`);
}

/** This API server's open streams, by user id. */
export class EventHub {
  private streams = new Map<string, Set<Stream>>();

  /** How many streams `userId` has open on this server. */
  count(userId: string): number {
    return this.streams.get(userId)?.size ?? 0;
  }

  /**
   * Starts sending `userId`'s events to `send`; call the result to stop. `close` ends that stream
   * when the server shuts down (`closeAll`).
   */
  subscribe(userId: string, send: Send, close: () => void = () => {}): () => void {
    const mine = this.streams.get(userId) ?? new Set<Stream>();
    const stream = { send, close };
    mine.add(stream);
    this.streams.set(userId, mine);
    return () => {
      mine.delete(stream);
      if (mine.size === 0) this.streams.delete(userId);
    };
  }

  /** Passes an event to its user's streams on this server, if they have any open. */
  deliver(event: FriendEvent): void {
    for (const { send } of this.streams.get(event.to) ?? []) send(event);
  }

  /**
   * Ends every open stream, for shutdown: an event stream never ends by itself, so the server
   * couldn't close (and the database pool after it) while one was open.
   */
  closeAll(): void {
    for (const mine of [...this.streams.values()]) {
      for (const { close } of [...mine]) close();
    }
  }

  /**
   * Feeds this hub from Postgres: every server runs this once at startup, and it resolves once
   * it's listening. If Postgres can't be reached yet, it retries with backoff (`retry`, from 1 s up
   * to 30 s) rather than leave the server without live events until a restart. Once listening,
   * postgres.js reconnects by itself. A payload that isn't an event is logged and dropped rather
   * than crashing the listener.
   */
  async listenTo(
    listen: (channel: string, onMessage: (payload: string) => void) => Promise<unknown>,
    log: Logger,
    retry = { firstMs: 1_000, maxMs: 30_000 },
  ): Promise<void> {
    const onMessage = (payload: string) => {
      try {
        this.deliver(JSON.parse(payload) as FriendEvent);
      } catch (error) {
        log.error("bad friend event", error);
      }
    };
    for (let wait = retry.firstMs; ; wait = Math.min(wait * 2, retry.maxMs)) {
      try {
        await listen(FRIEND_EVENTS, onMessage);
        return;
      } catch (error) {
        log.error("couldn't listen for friend events; retrying", error, { inMs: wait });
        await new Promise((resolve) => setTimeout(resolve, wait));
      }
    }
  }
}
