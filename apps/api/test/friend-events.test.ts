import {
  FRIEND_NOTIFICATIONS_PAGE,
  friendEventDataSchema,
  friendNotificationsSchema,
  MAX_EVENT_STREAMS_PER_USER,
} from "@forkyou/shared";
import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createDb } from "../src/db/client.js";
import { EventHub, type FriendEvent, notifyFriend } from "../src/lib/events.js";
import { memoryLogger } from "../src/lib/log.js";
import {
  createUser,
  createUserWithKey,
  createUserWithSession,
  json,
  makeApp,
  setupTestDb,
} from "./helpers.js";

const db = setupTestDb();

/** A hub fed by a real LISTEN connection, as in production: events travel through Postgres. */
const events = new EventHub();
const listener = createDb(process.env.TEST_DATABASE_URL as string);
beforeAll(() => events.listenTo(listener.listen, memoryLogger()));
afterAll(() => listener.close());

type Headers = Record<string, string>;
const app = (overrides = {}) => makeApp(db, { events, ...overrides });
const ask = (cookie: Record<string, string>, username: string) =>
  app().request("/v1/friends/requests", json({ username }, cookie));
const accept = (cookie: Record<string, string>, username: string) =>
  app().request(`/v1/friends/requests/${username}/accept`, { method: "POST", headers: cookie });
const markSeen = (cookie: Record<string, string>, body: unknown) =>
  app().request("/v1/friends/notifications/seen", json(body, cookie));

/**
 * Opens a live-event stream and reads it event by event. `next()` waits for the next event (or a
 * comment, with `comments`), so tests wait on what happens, never on a timer.
 */
async function openStream(cookie: Headers, overrides = {}) {
  const res = await app(overrides).request("/v1/me/events", { headers: cookie });
  const reader = (res.body as ReadableStream<Uint8Array>).getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  const next = async (
    comments = false,
  ): Promise<{ event?: string; data?: string; comment?: string }> => {
    for (;;) {
      const end = buffer.indexOf("\n\n");
      if (end >= 0) {
        const block = buffer.slice(0, end);
        buffer = buffer.slice(end + 2);
        if (block.startsWith(":")) {
          if (comments) return { comment: block.slice(1).trim() };
          continue;
        }
        const field = (name: string) =>
          block
            .split("\n")
            .find((line) => line.startsWith(`${name}:`))
            ?.slice(name.length + 1)
            .trim();
        return { event: field("event"), data: field("data") };
      }
      const { value, done } = await reader.read();
      if (done) throw new Error("the stream ended");
      buffer += decoder.decode(value, { stream: true });
    }
  };
  return { res, next, close: () => reader.cancel() };
}

/** Opens a stream and waits for `ready`, so it's subscribed before the test acts. */
async function listening(cookie: Headers, overrides = {}) {
  const stream = await openStream(cookie, overrides);
  expect(await stream.next()).toEqual({ event: "ready", data: "{}" });
  return stream;
}

const who = (data: string | undefined) =>
  friendEventDataSchema.parse(JSON.parse(data ?? "")).username;

describe("GET /v1/me/events", () => {
  it("is a private event stream that starts with ready", async () => {
    const ada = await createUserWithSession(db, "ada");

    const stream = await openStream(ada.cookie);

    expect(stream.res.status).toBe(200);
    expect(stream.res.headers.get("content-type")).toBe("text/event-stream");
    // no-transform: a proxy that compresses (the web app's /api rewrite does) buffers the stream
    // until it ends, so no event would arrive.
    expect(stream.res.headers.get("cache-control")).toBe("private, no-store, no-transform");
    expect(stream.res.headers.get("x-accel-buffering")).toBe("no");
    expect(await stream.next()).toEqual({ event: "ready", data: "{}" });
    await stream.close();
  });

  it("tells you live when someone sends you a request, through Postgres", async () => {
    const ada = await createUserWithSession(db, "ada");
    const linus = await createUserWithSession(db, "linus");
    const stream = await listening(linus.cookie);

    await app().request("/v1/friends/requests", json({ username: "linus" }, ada.cookie));

    const event = await stream.next();
    expect(event.event).toBe("friend_request");
    expect(who(event.data)).toBe("ada");
    await stream.close();
  });

  it("says who sent it with their avatar, so the toast can show their face", async () => {
    const ada = await createUserWithSession(db, "ada");
    const linus = await createUserWithSession(db, "linus");
    await db.execute(
      sql`update users set avatar_url = 'https://avatars.githubusercontent.com/u/1' where username = 'ada'`,
    );
    const stream = await listening(linus.cookie);

    await app().request("/v1/friends/requests", json({ username: "linus" }, ada.cookie));

    const event = await stream.next();
    expect(JSON.parse(event.data ?? "")).toEqual({
      username: "ada",
      avatarUrl: "https://avatars.githubusercontent.com/u/1",
    });
    await stream.close();
  });

  it("tells whoever asked when their request is accepted, by accepting or by asking back", async () => {
    const ada = await createUserWithSession(db, "ada");
    const linus = await createUserWithSession(db, "linus");
    const grace = await createUserWithSession(db, "grace");
    await app().request("/v1/friends/requests", json({ username: "linus" }, ada.cookie));
    await app().request("/v1/friends/requests", json({ username: "grace" }, ada.cookie));
    const stream = await listening(ada.cookie);

    await app().request("/v1/friends/requests/ada/accept", {
      method: "POST",
      headers: linus.cookie,
    });
    await app().request("/v1/friends/requests", json({ username: "ada" }, grace.cookie));

    const first = await stream.next();
    const second = await stream.next();
    expect([first.event, who(first.data)]).toEqual(["friend_accepted", "linus"]);
    expect([second.event, who(second.data)]).toEqual(["friend_accepted", "grace"]);
    await stream.close();
  });

  it("sends nothing for a request that didn't happen, and nothing to anyone else", async () => {
    const ada = await createUserWithSession(db, "ada");
    const linus = await createUserWithSession(db, "linus");
    const grace = await createUserWithSession(db, "grace");
    await app().request("/v1/friends/blocks", json({ username: "ada" }, linus.cookie));
    const stream = await listening(linus.cookie);

    // Refused (linus blocked ada), then a request to someone else: neither reaches linus.
    await app().request("/v1/friends/requests", json({ username: "linus" }, ada.cookie));
    await app().request("/v1/friends/requests", json({ username: "grace" }, ada.cookie));
    // The next thing linus hears is grace's request, so nothing came before it.
    await app().request("/v1/friends/requests", json({ username: "linus" }, grace.cookie));

    const event = await stream.next();
    expect([event.event, who(event.data)]).toEqual(["friend_request", "grace"]);
    await stream.close();
  });

  it("sends nothing for asking again while your request waits, or for a refused accept", async () => {
    const ada = await createUserWithSession(db, "ada");
    const linus = await createUserWithSession(db, "linus");
    const grace = await createUserWithSession(db, "grace");
    await ask(ada.cookie, "linus");
    const forLinus = await listening(linus.cookie);
    const forAda = await listening(ada.cookie);

    // Asked again while waiting: nothing for linus. Accepting a request nobody sent: nothing for ada.
    await ask(ada.cookie, "linus");
    await accept(ada.cookie, "grace");
    // So the next thing each hears is grace's request.
    await ask(grace.cookie, "linus");
    await ask(grace.cookie, "ada");

    const linusHears = await forLinus.next();
    const adaHears = await forAda.next();
    expect([linusHears.event, who(linusHears.data)]).toEqual(["friend_request", "grace"]);
    expect([adaHears.event, who(adaHears.data)]).toEqual(["friend_request", "grace"]);
    await forLinus.close();
    await forAda.close();
  });

  it("ends every open stream when the server shuts down", async () => {
    const ada = await createUserWithSession(db, "ada");
    const hub = new EventHub();
    const stream = await listening(ada.cookie, { events: hub });

    hub.closeAll();

    await expect(stream.next()).rejects.toThrow("the stream ended");
  });

  it("ends a stream once it's been open its maximum time, so the browser signs in again", async () => {
    const ada = await createUserWithSession(db, "ada");

    const stream = await listening(ada.cookie, { eventMaxLifetimeMs: 20 });

    await expect(stream.next()).rejects.toThrow("the stream ended");
  });

  it("sends a comment while it's idle, so proxies keep it open", async () => {
    const ada = await createUserWithSession(db, "ada");

    const stream = await listening(ada.cookie, { eventKeepAliveMs: 5 });

    expect(await stream.next(true)).toEqual({ comment: "keep-alive" });
    await stream.close();
  });

  it(`refuses with 429 past ${MAX_EVENT_STREAMS_PER_USER} streams for one person`, async () => {
    const ada = await createUserWithSession(db, "ada");
    const hub = new EventHub();
    for (let i = 0; i < MAX_EVENT_STREAMS_PER_USER; i++) hub.subscribe(ada.user.id, () => {});

    const res = await makeApp(db, { events: hub }).request("/v1/me/events", {
      headers: ada.cookie,
    });

    expect(res.status).toBe(429);
    expect(((await res.json()) as { error: { code: string } }).error.code).toBe("too_many_streams");
  });

  it("stops sending to a stream once it's closed", async () => {
    const ada = await createUserWithSession(db, "ada");
    const hub = new EventHub();
    const stream = await listening(ada.cookie, { events: hub, eventKeepAliveMs: 5 });
    expect(hub.count(ada.user.id)).toBe(1);

    await stream.close();
    // The server hears the disconnect at once; wait for that rather than for a fixed time.
    const giveUpAt = Date.now() + 5_000;
    while (hub.count(ada.user.id) > 0 && Date.now() < giveUpAt) {
      await new Promise((resolve) => setImmediate(resolve));
    }

    expect(hub.count(ada.user.id)).toBe(0);
  });

  it("needs a browser session: 401 without one, and for an API key", async () => {
    const { auth } = await createUserWithKey(db, "ada");

    expect((await app().request("/v1/me/events")).status).toBe(401);
    expect((await app().request("/v1/me/events", { headers: auth })).status).toBe(401);
  });
});

describe("GET /v1/friends/notifications", () => {
  const notifications = async (cookie: Headers) => {
    const res = await app().request("/v1/friends/notifications", { headers: cookie });
    return { res, body: friendNotificationsSchema.parse(await res.json()) };
  };

  it("counts the requests waiting for you, and lists acceptances you haven't seen", async () => {
    const ada = await createUserWithSession(db, "ada");
    const linus = await createUserWithSession(db, "linus");
    const grace = await createUserWithSession(db, "grace");
    await createUser(db, "ken");
    await app().request("/v1/friends/requests", json({ username: "ada" }, linus.cookie));
    await app().request("/v1/friends/requests", json({ username: "grace" }, ada.cookie));
    await app().request("/v1/friends/requests", json({ username: "ken" }, ada.cookie));
    await app().request("/v1/friends/requests/ada/accept", {
      method: "POST",
      headers: grace.cookie,
    });

    const { res, body } = await notifications(ada.cookie);

    expect(res.headers.get("cache-control")).toBe("private, no-store");
    expect(body).toEqual({ incoming: 1, accepted: [{ username: "grace", avatarUrl: null }] });
  });

  it("lists each acceptance once: marking the shown ones seen clears them", async () => {
    const ada = await createUserWithSession(db, "ada");
    const grace = await createUserWithSession(db, "grace");
    await ask(ada.cookie, "grace");
    await accept(grace.cookie, "ada");

    const seen = await markSeen(ada.cookie, { usernames: ["GRACE"] });

    expect(seen.status).toBe(204);
    expect((await notifications(ada.cookie)).body).toEqual({ incoming: 0, accepted: [] });
  });

  it("keeps an acceptance that came after the tab looked, so it's never lost", async () => {
    const ada = await createUserWithSession(db, "ada");
    const grace = await createUserWithSession(db, "grace");
    const linus = await createUserWithSession(db, "linus");
    await ask(ada.cookie, "grace");
    await ask(ada.cookie, "linus");
    await accept(grace.cookie, "ada");
    const shown = (await notifications(ada.cookie)).body.accepted.map((a) => a.username);
    // linus accepts after the tab looked, while no stream is open.
    await accept(linus.cookie, "ada");

    await markSeen(ada.cookie, { usernames: shown });

    expect(shown).toEqual(["grace"]);
    expect((await notifications(ada.cookie)).body.accepted.map((a) => a.username)).toEqual([
      "linus",
    ]);
  });

  it("lists at most one page of acceptances, oldest first, and the rest once those are seen", async () => {
    const ada = await createUserWithSession(db, "ada");
    // One more than a page of friends who accepted ada's requests, a minute apart: f1 first.
    await db.execute(sql`
      with friends as (
        insert into users (github_id, username)
        select 900000 + n, 'f' || n from generate_series(1, ${FRIEND_NOTIFICATIONS_PAGE + 1}) n
        returning id, username
      )
      insert into friendships (user_a, user_b, requested_by, status, accepted_at)
      select least(f.id, me.id), greatest(f.id, me.id), me.id, 'accepted',
        now() + (substr(f.username, 2)::int * interval '1 minute')
      from friends f, users me where me.username = 'ada'`);

    const first = (await notifications(ada.cookie)).body.accepted.map((a) => a.username);
    await markSeen(ada.cookie, { usernames: first });
    const rest = (await notifications(ada.cookie)).body.accepted.map((a) => a.username);

    expect(first.length).toBe(FRIEND_NOTIFICATIONS_PAGE);
    expect([first[0], first.at(-1)]).toEqual(["f1", `f${FRIEND_NOTIFICATIONS_PAGE}`]);
    expect(rest).toEqual([`f${FRIEND_NOTIFICATIONS_PAGE + 1}`]);
  });

  it("marks seen an acceptance by someone whose username Postgres could read as NULL", async () => {
    const ada = await createUserWithSession(db, "ada");
    const nobody = await createUserWithSession(db, "null");
    await ask(ada.cookie, "null");
    await accept(nobody.cookie, "ada");

    await markSeen(ada.cookie, { usernames: ["null"] });

    expect((await notifications(ada.cookie)).body.accepted).toEqual([]);
  });

  it("shows an acceptance by asking back to the person who asked first", async () => {
    const ada = await createUserWithSession(db, "ada");
    const grace = await createUserWithSession(db, "grace");
    await ask(ada.cookie, "grace");

    await ask(grace.cookie, "ada");

    expect((await notifications(ada.cookie)).body.accepted.map((a) => a.username)).toEqual([
      "grace",
    ]);
  });

  it("refuses with 400 to mark something that isn't a list of usernames", async () => {
    const ada = await createUserWithSession(db, "ada");

    const statuses = [
      (await markSeen(ada.cookie, {})).status,
      (await markSeen(ada.cookie, { usernames: [] })).status,
      (await markSeen(ada.cookie, { usernames: ["a,b"] })).status,
    ];

    expect(statuses).toEqual([400, 400, 400]);
  });

  it("shows an acceptance only to the person who asked", async () => {
    const ada = await createUserWithSession(db, "ada");
    const grace = await createUserWithSession(db, "grace");
    await app().request("/v1/friends/requests", json({ username: "grace" }, ada.cookie));
    await app().request("/v1/friends/requests/ada/accept", {
      method: "POST",
      headers: grace.cookie,
    });

    expect((await notifications(grace.cookie)).body).toEqual({ incoming: 0, accepted: [] });
  });

  it("needs a browser session", async () => {
    const { auth } = await createUserWithKey(db, "ada");

    expect((await app().request("/v1/friends/notifications", { headers: auth })).status).toBe(401);
    expect((await markSeen(auth, { usernames: ["x"] })).status).toBe(401);
  });
});

describe("EventHub", () => {
  const event = (to: string, username = "ada"): FriendEvent => ({
    to,
    type: "friend_request",
    username,
    avatarUrl: null,
  });

  it("delivers an event to every open stream of its user, and no one else", () => {
    const hub = new EventHub();
    const one: FriendEvent[] = [];
    const two: FriendEvent[] = [];
    const other: FriendEvent[] = [];
    hub.subscribe("u1", (e) => one.push(e));
    hub.subscribe("u1", (e) => two.push(e));
    hub.subscribe("u2", (e) => other.push(e));

    hub.deliver(event("u1"));

    expect([one, two, other]).toEqual([[event("u1")], [event("u1")], []]);
  });

  it("stops delivering to a stream once it unsubscribes", () => {
    const hub = new EventHub();
    const got: FriendEvent[] = [];
    const stop = hub.subscribe("u1", (e) => got.push(e));

    stop();
    hub.deliver(event("u1"));

    expect(got).toEqual([]);
    expect(hub.count("u1")).toBe(0);
  });

  it("logs and drops a payload that isn't an event, and keeps listening", async () => {
    const log = memoryLogger();
    const hub = new EventHub();
    const got: FriendEvent[] = [];
    const ada = await createUser(db, "ada");
    hub.subscribe(ada.id, (e) => got.push(e));
    let feed: (payload: string) => void = () => {};
    await hub.listenTo(async (_channel, onMessage) => {
      feed = onMessage;
    }, log);

    feed("not json");
    feed(JSON.stringify(event(ada.id)));

    expect(log.lines.map((line) => line.msg)).toContain("bad friend event");
    expect(got).toEqual([event(ada.id)]);
  });

  it("keeps trying to listen when Postgres can't be reached at first", async () => {
    const log = memoryLogger();
    const hub = new EventHub();
    let tries = 0;

    await hub.listenTo(
      async () => {
        tries++;
        if (tries < 3) throw new Error("ECONNREFUSED");
      },
      log,
      { firstMs: 1, maxMs: 2 },
    );

    expect(tries).toBe(3);
    expect(
      log.lines.filter((line) => line.msg === "couldn't listen for friend events; retrying"),
    ).toHaveLength(2);
  });

  it("sends only once the transaction commits", async () => {
    const ada = await createUser(db, "ada");
    const got: FriendEvent[] = [];
    const stop = events.subscribe(ada.id, (e) => got.push(e));

    await db
      .transaction(async (tx) => {
        await notifyFriend(tx, event(ada.id, "rolled-back"));
        throw new Error("roll back");
      })
      .catch(() => {});
    await db.transaction((tx) => notifyFriend(tx, event(ada.id, "committed")));
    const giveUpAt = Date.now() + 5_000;
    while (got.length === 0 && Date.now() < giveUpAt) {
      await new Promise((resolve) => setImmediate(resolve));
    }
    stop();

    expect(got.map((e) => e.username)).toEqual(["committed"]);
  });
});
