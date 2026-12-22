import { MAX_EVENT_STREAMS_PER_USER } from "@forkyou/shared";
import { Hono } from "hono";
import { streamSSE } from "hono/streaming";
import type { AppEnv } from "../../context.js";
import { AppError } from "../../lib/errors.js";
import { requireAuth } from "../../middleware/auth.js";

export const eventRoutes = new Hono<AppEnv>()
  /*
   * Live friend events (ADR 0027), as Server-Sent Events: `ready` once it's open, then
   * `friend_request` and `friend_accepted` as they happen, and a comment every
   * `eventKeepAliveMs` so proxies don't close an idle stream. The session is checked once, when it
   * opens. An open stream costs memory, not queries: events come from Postgres `NOTIFY`.
   */
  .get("/me/events", requireAuth("session"), (c) => {
    const { events, eventKeepAliveMs, eventMaxLifetimeMs } = c.var.deps;
    const me = c.var.user;
    if (events.count(me.id) >= MAX_EVENT_STREAMS_PER_USER) {
      throw new AppError(
        429,
        "too_many_streams",
        `At most ${MAX_EVENT_STREAMS_PER_USER} live streams at once. Close another tab.`,
      );
    }
    const res = streamSSE(c, async (stream) => {
      // Resolves when the client goes, or the server ends the stream (shutdown, lifetime), so the
      // wait between keep-alives never holds a closed stream open.
      const ended = new Promise<void>((resolve) => stream.onAbort(resolve));
      const stop = events.subscribe(
        me.id,
        (event) => {
          void stream.writeSSE({
            event: event.type,
            data: JSON.stringify({ username: event.username, avatarUrl: event.avatarUrl }),
          });
        },
        () => stream.abort(),
      );
      const deadline = performance.now() + eventMaxLifetimeMs;
      await stream.writeSSE({ event: "ready", data: "{}" });
      while (!stream.aborted && performance.now() < deadline) {
        const wait = Math.min(eventKeepAliveMs, Math.max(0, deadline - performance.now()));
        await Promise.race([stream.sleep(wait), ended]);
        if (!stream.aborted && performance.now() < deadline) {
          await stream.write(": keep-alive\n\n");
        }
      }
      stop();
    });
    // streamSSE sets `no-cache`; this is one person's stream, so never store it anywhere, and ask
    // proxies that buffer (nginx) to pass each event straight on. no-transform stops a proxy from
    // compressing it: the web app's /api rewrite gzips otherwise, holding every event until the
    // stream ends.
    res.headers.set("Cache-Control", "private, no-store, no-transform");
    res.headers.set("X-Accel-Buffering", "no");
    return res;
  });
