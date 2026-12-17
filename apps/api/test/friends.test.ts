import {
  accountExportSchema,
  FRIEND_REQUESTS_PER_DAY,
  friendRequestResultSchema,
  friendsResponseSchema,
} from "@forkyou/shared";
import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { friendships, users } from "../src/db/schema.js";
import {
  createUser,
  createUserWithKey,
  createUserWithSession,
  json,
  makeApp,
  NOW,
  setupTestDb,
} from "./helpers.js";

const db = setupTestDb();

type Headers = Record<string, string>;

const ask = (from: Headers, username: string, app = makeApp(db)) =>
  app.request("/v1/friends/requests", json({ username }, from));
const accept = (from: Headers, username: string) =>
  makeApp(db).request(`/v1/friends/requests/${username}/accept`, { method: "POST", headers: from });
const dropRequest = (from: Headers, username: string) =>
  makeApp(db).request(`/v1/friends/requests/${username}`, { method: "DELETE", headers: from });
const unfriend = (from: Headers, username: string) =>
  makeApp(db).request(`/v1/friends/${username}`, { method: "DELETE", headers: from });

/** The signed-in user's friends list, as usernames in each group. */
async function lists(cookie: Headers) {
  const res = await makeApp(db).request("/v1/friends", { headers: cookie });
  const body = friendsResponseSchema.parse(await res.json());
  return {
    friends: body.friends.map((f) => f.username),
    incoming: body.incoming.map((f) => f.username),
    outgoing: body.outgoing.map((f) => f.username),
  };
}

const errorCode = async (res: Response) =>
  ((await res.json()) as { error: { code: string } }).error.code;

describe("GET /v1/friends", () => {
  it("starts empty", async () => {
    const { cookie } = await createUserWithSession(db, "ada");

    const res = await makeApp(db).request("/v1/friends", { headers: cookie });

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ friends: [], incoming: [], outgoing: [] });
  });

  it("needs a browser session: an API key can't read friends", async () => {
    const { auth } = await createUserWithKey(db, "ada");

    expect((await makeApp(db).request("/v1/friends", { headers: auth })).status).toBe(401);
    expect((await makeApp(db).request("/v1/friends")).status).toBe(401);
  });

  it("lists each person with their avatar and when, friends by when you became friends", async () => {
    const ada = await createUserWithSession(db, "ada");
    const linus = await createUserWithSession(db, "linus");
    await ask(ada.cookie, "linus");
    await accept(linus.cookie, "ada");

    const res = await makeApp(db).request("/v1/friends", { headers: ada.cookie });

    expect(await res.json()).toEqual({
      friends: [{ username: "linus", avatarUrl: null, since: NOW.toISOString() }],
      incoming: [],
      outgoing: [],
    });
  });
});

describe("POST /v1/friends/requests", () => {
  it("sends a request that waits for the other person", async () => {
    const ada = await createUserWithSession(db, "ada");
    const linus = await createUserWithSession(db, "linus");

    const res = await ask(ada.cookie, "linus");

    expect(res.status).toBe(201);
    expect(friendRequestResultSchema.parse(await res.json())).toEqual({ status: "pending" });
    expect(await lists(ada.cookie)).toEqual({ friends: [], incoming: [], outgoing: ["linus"] });
    expect(await lists(linus.cookie)).toEqual({ friends: [], incoming: ["ada"], outgoing: [] });
  });

  it("finds the other person in any case", async () => {
    const ada = await createUserWithSession(db, "ada");
    await createUser(db, "Linus");

    expect((await ask(ada.cookie, "LINUS")).status).toBe(201);
    expect((await lists(ada.cookie)).outgoing).toEqual(["Linus"]);
  });

  it("makes you friends when they had already asked you", async () => {
    const ada = await createUserWithSession(db, "ada");
    const linus = await createUserWithSession(db, "linus");
    await ask(ada.cookie, "linus");

    const res = await ask(linus.cookie, "ada");

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ status: "friends" });
    expect(await lists(ada.cookie)).toEqual({ friends: ["linus"], incoming: [], outgoing: [] });
    expect(await lists(linus.cookie)).toEqual({ friends: ["ada"], incoming: [], outgoing: [] });
  });

  it("ends up friends, not with two requests, when both ask at the same moment", async () => {
    const ada = await createUserWithSession(db, "ada");
    const linus = await createUserWithSession(db, "linus");

    const results = await Promise.all([ask(ada.cookie, "linus"), ask(linus.cookie, "ada")]);

    expect(results.map((r) => r.status).sort()).toEqual([200, 201]);
    expect(await lists(ada.cookie)).toEqual({ friends: ["linus"], incoming: [], outgoing: [] });
    expect(await db.select().from(friendships)).toHaveLength(1);
  });

  it("changes nothing when you ask again while your request waits", async () => {
    const ada = await createUserWithSession(db, "ada");
    await createUser(db, "linus");
    await ask(ada.cookie, "linus");

    const res = await ask(ada.cookie, "linus");

    expect(res.status).toBe(201);
    expect(await res.json()).toEqual({ status: "pending" });
    expect(await db.select().from(friendships)).toHaveLength(1);
    const [me] = await db.select().from(users).where(eq(users.username, "ada"));
    expect(me?.friendRequestsSent).toBe(1);
  });

  it("refuses with 409 when you're already friends", async () => {
    const ada = await createUserWithSession(db, "ada");
    const linus = await createUserWithSession(db, "linus");
    await ask(ada.cookie, "linus");
    await accept(linus.cookie, "ada");

    const res = await ask(ada.cookie, "linus");

    expect(res.status).toBe(409);
    expect(await errorCode(res)).toBe("already_friends");
  });

  it("refuses with 404 for an account that doesn't exist", async () => {
    const ada = await createUserWithSession(db, "ada");

    const res = await ask(ada.cookie, "nobody");

    expect(res.status).toBe(404);
    expect(await errorCode(res)).toBe("not_found");
  });

  it("refuses with 400 to make you your own friend", async () => {
    const ada = await createUserWithSession(db, "ada");

    const res = await ask(ada.cookie, "ADA");

    expect(res.status).toBe(400);
    expect(await errorCode(res)).toBe("cannot_friend_self");
  });

  it("refuses with 400 for a name that can't be a username", async () => {
    const ada = await createUserWithSession(db, "ada");

    expect((await ask(ada.cookie, "")).status).toBe(400);
    expect((await ask(ada.cookie, "x".repeat(40))).status).toBe(400);
  });

  it("needs a browser session: an API key can't send requests", async () => {
    const { auth } = await createUserWithKey(db, "ada");
    await createUser(db, "linus");

    expect((await ask(auth, "linus")).status).toBe(401);
  });

  it(`allows ${FRIEND_REQUESTS_PER_DAY} requests a day, then refuses with 429 until the next UTC day`, async () => {
    const ada = await createUserWithSession(db, "ada");
    for (let i = 0; i <= FRIEND_REQUESTS_PER_DAY; i++) await createUser(db, `dev${i}`);
    const sent: number[] = [];
    for (let i = 0; i < FRIEND_REQUESTS_PER_DAY; i++) {
      sent.push((await ask(ada.cookie, `dev${i}`)).status);
    }
    expect(sent).toEqual(Array(FRIEND_REQUESTS_PER_DAY).fill(201));

    const over = await ask(ada.cookie, `dev${FRIEND_REQUESTS_PER_DAY}`);
    expect(over.status).toBe(429);
    expect(await errorCode(over)).toBe("friend_request_limit");

    const tomorrow = makeApp(db, { now: () => new Date("2026-11-17T00:00:01.000Z") });
    expect((await ask(ada.cookie, `dev${FRIEND_REQUESTS_PER_DAY}`, tomorrow)).status).toBe(201);
  });

  it("still counts a request you cancelled, so cancelling can't get round the limit", async () => {
    const ada = await createUserWithSession(db, "ada");
    await createUser(db, "linus");
    await db
      .update(users)
      .set({ friendRequestsDay: "2026-11-16", friendRequestsSent: FRIEND_REQUESTS_PER_DAY - 1 })
      .where(eq(users.username, "ada"));
    await ask(ada.cookie, "linus");
    await dropRequest(ada.cookie, "linus");

    const res = await ask(ada.cookie, "linus");

    expect(res.status).toBe(429);
  });

  it("doesn't count accepting someone's request by asking them back", async () => {
    const ada = await createUserWithSession(db, "ada");
    const linus = await createUserWithSession(db, "linus");
    await ask(linus.cookie, "ada");
    await db
      .update(users)
      .set({ friendRequestsDay: "2026-11-16", friendRequestsSent: FRIEND_REQUESTS_PER_DAY })
      .where(eq(users.username, "ada"));

    const res = await ask(ada.cookie, "linus");

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ status: "friends" });
  });

  it("can ask an account staff have hidden: moderation keeps it off boards, not out of friends", async () => {
    const ada = await createUserWithSession(db, "ada");
    const grace = await createUser(db, "grace");
    await db.update(users).set({ leaderboardHiddenAt: NOW }).where(eq(users.id, grace.id));

    expect((await ask(ada.cookie, "grace")).status).toBe(201);
    expect((await lists(ada.cookie)).outgoing).toEqual(["grace"]);
  });
});

describe("POST /v1/friends/requests/:username/accept", () => {
  it("accepts a request someone sent you", async () => {
    const ada = await createUserWithSession(db, "ada");
    const linus = await createUserWithSession(db, "linus");
    await ask(ada.cookie, "linus");

    const res = await accept(linus.cookie, "ADA");

    expect(res.status).toBe(204);
    expect(await lists(ada.cookie)).toEqual({ friends: ["linus"], incoming: [], outgoing: [] });
    const [row] = await db.select().from(friendships);
    expect(row?.acceptedAt).toEqual(NOW);
  });

  it("refuses with 404 to accept your own request for them", async () => {
    const ada = await createUserWithSession(db, "ada");
    await createUser(db, "linus");
    await ask(ada.cookie, "linus");

    const res = await accept(ada.cookie, "linus");

    expect(res.status).toBe(404);
    expect((await lists(ada.cookie)).outgoing).toEqual(["linus"]);
  });

  it("refuses with 404 when nobody asked", async () => {
    const ada = await createUserWithSession(db, "ada");
    await createUser(db, "linus");

    expect((await accept(ada.cookie, "linus")).status).toBe(404);
    expect((await accept(ada.cookie, "nobody")).status).toBe(404);
  });
});

describe("DELETE /v1/friends/requests/:username", () => {
  it("declines a request quietly: it's gone for both of you", async () => {
    const ada = await createUserWithSession(db, "ada");
    const linus = await createUserWithSession(db, "linus");
    await ask(ada.cookie, "linus");

    const res = await dropRequest(linus.cookie, "ada");

    expect(res.status).toBe(204);
    expect(await lists(ada.cookie)).toEqual({ friends: [], incoming: [], outgoing: [] });
    expect(await lists(linus.cookie)).toEqual({ friends: [], incoming: [], outgoing: [] });
  });

  it("cancels a request you sent", async () => {
    const ada = await createUserWithSession(db, "ada");
    const linus = await createUserWithSession(db, "linus");
    await ask(ada.cookie, "linus");

    expect((await dropRequest(ada.cookie, "linus")).status).toBe(204);
    expect((await lists(linus.cookie)).incoming).toEqual([]);
  });

  it("lets someone ask again after a decline", async () => {
    const ada = await createUserWithSession(db, "ada");
    const linus = await createUserWithSession(db, "linus");
    await ask(ada.cookie, "linus");
    await dropRequest(linus.cookie, "ada");

    expect((await ask(ada.cookie, "linus")).status).toBe(201);
  });

  it("refuses with 404 when no request waits, and never ends a friendship", async () => {
    const ada = await createUserWithSession(db, "ada");
    const linus = await createUserWithSession(db, "linus");
    expect((await dropRequest(ada.cookie, "linus")).status).toBe(404);
    await ask(ada.cookie, "linus");
    await accept(linus.cookie, "ada");

    expect((await dropRequest(ada.cookie, "linus")).status).toBe(404);
    expect((await lists(ada.cookie)).friends).toEqual(["linus"]);
  });
});

describe("DELETE /v1/friends/:username", () => {
  it("ends a friendship from either side, for both", async () => {
    const ada = await createUserWithSession(db, "ada");
    const linus = await createUserWithSession(db, "linus");
    await ask(ada.cookie, "linus");
    await accept(linus.cookie, "ada");

    const res = await unfriend(linus.cookie, "ada");

    expect(res.status).toBe(204);
    expect(await lists(ada.cookie)).toEqual({ friends: [], incoming: [], outgoing: [] });
    expect(await lists(linus.cookie)).toEqual({ friends: [], incoming: [], outgoing: [] });
  });

  it("refuses with 404 when you aren't friends, and leaves a waiting request alone", async () => {
    const ada = await createUserWithSession(db, "ada");
    await createUser(db, "linus");
    await ask(ada.cookie, "linus");

    expect((await unfriend(ada.cookie, "linus")).status).toBe(404);
    expect((await lists(ada.cookie)).outgoing).toEqual(["linus"]);
  });
});

describe("friends and the account", () => {
  it("puts your friends and requests in your data export", async () => {
    const ada = await createUserWithSession(db, "ada");
    const linus = await createUserWithSession(db, "linus");
    const grace = await createUserWithSession(db, "grace");
    await createUser(db, "ken");
    await ask(ada.cookie, "linus");
    await accept(linus.cookie, "ada");
    await ask(grace.cookie, "ada");
    await ask(ada.cookie, "ken");

    const res = await makeApp(db).request("/v1/me/export", { headers: ada.cookie });
    const body = accountExportSchema.parse(await res.json());

    expect(body.friends).toEqual([
      { username: "linus", status: "friends", since: NOW.toISOString() },
      { username: "grace", status: "incoming", since: NOW.toISOString() },
      { username: "ken", status: "outgoing", since: NOW.toISOString() },
    ]);
  });

  it("deletes your friendships and requests with your account", async () => {
    const ada = await createUserWithSession(db, "ada");
    const linus = await createUserWithSession(db, "linus");
    await createUser(db, "ken");
    await ask(ada.cookie, "linus");
    await accept(linus.cookie, "ada");
    await ask(ada.cookie, "ken");

    const res = await makeApp(db).request("/v1/me", {
      method: "DELETE",
      headers: { "Content-Type": "application/json", ...ada.cookie },
      body: JSON.stringify({ confirm: "ada" }),
    });

    expect(res.status).toBe(204);
    expect(await db.select().from(friendships)).toEqual([]);
    expect(await lists(linus.cookie)).toEqual({ friends: [], incoming: [], outgoing: [] });
  });
});
