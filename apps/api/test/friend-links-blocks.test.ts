import {
  accountExportSchema,
  FRIEND_REQUESTS_PER_DAY,
  friendLinkCreatedSchema,
  friendLinkOwnerSchema,
  friendsResponseSchema,
} from "@forkyou/shared";
import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { friendBlocks, friendships, users } from "../src/db/schema.js";
import { sha256 } from "../src/lib/crypto.js";
import {
  createUser,
  createUserWithKey,
  createUserWithSession,
  expectSameAnswer,
  json,
  makeApp,
  NOW,
  setupTestDb,
} from "./helpers.js";

const db = setupTestDb();

type Headers = Record<string, string>;

const app = () => makeApp(db);
const makeLink = async (cookie: Headers) => {
  const res = await app().request("/v1/me/friend-link", { method: "POST", headers: cookie });
  return friendLinkCreatedSchema.parse(await res.json()).token;
};
const resolve = (cookie: Headers, token: string) =>
  app().request("/v1/friends/links/resolve", json({ token }, cookie));
const askByLink = (cookie: Headers, token: string) =>
  app().request("/v1/friends/requests", json({ token }, cookie));
const askByName = (cookie: Headers, username: string) =>
  app().request("/v1/friends/requests", json({ username }, cookie));
const accept = (cookie: Headers, username: string) =>
  app().request(`/v1/friends/requests/${username}/accept`, { method: "POST", headers: cookie });
const block = (cookie: Headers, username: string) =>
  app().request("/v1/friends/blocks", json({ username }, cookie));
const unblock = (cookie: Headers, username: string) =>
  app().request(`/v1/friends/blocks/${username}`, { method: "DELETE", headers: cookie });

async function friendsOf(cookie: Headers) {
  const res = await app().request("/v1/friends", { headers: cookie });
  return friendsResponseSchema.parse(await res.json());
}

/** A made-up token of the right shape that no link has. */
const UNKNOWN_TOKEN = "x".repeat(43);

const setUser = (id: string, values: Partial<typeof users.$inferInsert>) =>
  db.update(users).set(values).where(eq(users.id, id));

describe("your friend link", () => {
  it("makes a link, shows its token once and keeps only its hash", async () => {
    const ada = await createUserWithSession(db, "ada");

    const res = await app().request("/v1/me/friend-link", { method: "POST", headers: ada.cookie });

    expect(res.status).toBe(201);
    const { token } = friendLinkCreatedSchema.parse(await res.json());
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    const [row] = await db.select().from(users).where(eq(users.id, ada.user.id));
    expect(row?.friendLinkHash).toBe(sha256(token));
    expect((await friendsOf(ada.cookie)).link).toEqual({ createdAt: NOW.toISOString() });
  });

  it("stops the old link working when you make a new one", async () => {
    const ada = await createUserWithSession(db, "ada");
    const linus = await createUserWithSession(db, "linus");
    const old = await makeLink(ada.cookie);

    const fresh = await makeLink(ada.cookie);

    expect((await resolve(linus.cookie, old)).status).toBe(404);
    expect((await resolve(linus.cookie, fresh)).status).toBe(200);
  });

  it("turns the link off, and turning it off again changes nothing", async () => {
    const ada = await createUserWithSession(db, "ada");
    const linus = await createUserWithSession(db, "linus");
    const token = await makeLink(ada.cookie);

    const off = await app().request("/v1/me/friend-link", {
      method: "DELETE",
      headers: ada.cookie,
    });
    const again = await app().request("/v1/me/friend-link", {
      method: "DELETE",
      headers: ada.cookie,
    });

    expect([off.status, again.status]).toEqual([204, 204]);
    expect((await friendsOf(ada.cookie)).link).toBeNull();
    expect((await resolve(linus.cookie, token)).status).toBe(404);
  });
});

describe("POST /v1/friends/links/resolve", () => {
  it("says whose link it is, and that you aren't connected yet", async () => {
    const ada = await createUserWithSession(db, "ada");
    const linus = await createUserWithSession(db, "linus");
    const token = await makeLink(ada.cookie);

    const res = await resolve(linus.cookie, token);

    expect(res.status).toBe(200);
    expect(friendLinkOwnerSchema.parse(await res.json())).toEqual({
      username: "ada",
      avatarUrl: null,
      status: "none",
    });
  });

  it("says how you're connected already, and when it's your own link", async () => {
    const ada = await createUserWithSession(db, "ada");
    const linus = await createUserWithSession(db, "linus");
    const token = await makeLink(ada.cookie);
    const status = async (cookie: Headers) =>
      (
        (await (await resolve(cookie, token)).json()) as {
          status: string;
        }
      ).status;

    const own = await status(ada.cookie);
    await askByName(linus.cookie, "ada");
    const asked = await status(linus.cookie);
    await accept(ada.cookie, "linus");
    const friends = await status(linus.cookie);

    expect([own, asked, friends]).toEqual(["self", "outgoing", "friends"]);
  });

  it("shows a request the link's owner sent you as incoming", async () => {
    const ada = await createUserWithSession(db, "ada");
    const linus = await createUserWithSession(db, "linus");
    const token = await makeLink(ada.cookie);
    await askByName(ada.cookie, "linus");

    expect(((await (await resolve(linus.cookie, token)).json()) as { status: string }).status).toBe(
      "incoming",
    );
  });

  it("refuses with 404 for an unknown link", async () => {
    const linus = await createUserWithSession(db, "linus");

    const res = await resolve(linus.cookie, UNKNOWN_TOKEN);

    expect(res.status).toBe(404);
  });

  it("says when the link's owner blocked you (ADR 0027)", async () => {
    const ada = await createUserWithSession(db, "ada");
    const linus = await createUserWithSession(db, "linus");
    const token = await makeLink(ada.cookie);
    await block(ada.cookie, "linus");

    const res = await resolve(linus.cookie, token);

    expect(res.status).toBe(200);
    expect(friendLinkOwnerSchema.parse(await res.json())).toEqual({
      username: "ada",
      avatarUrl: null,
      status: "blocked_you",
    });
  });

  it("says you've blocked the owner, and does so even after they block you back", async () => {
    const ada = await createUserWithSession(db, "ada");
    const linus = await createUserWithSession(db, "linus");
    const token = await makeLink(ada.cookie);
    await block(linus.cookie, "ada");
    const status = async () =>
      ((await (await resolve(linus.cookie, token)).json()) as { status: string }).status;

    const before = await status();
    await block(ada.cookie, "linus");
    const after = await status();

    expect([before, after]).toEqual(["blocked", "blocked"]);
  });

  it("refuses with 400 for something that can't be a link's token", async () => {
    const linus = await createUserWithSession(db, "linus");

    expect((await resolve(linus.cookie, "short")).status).toBe(400);
  });
});

describe("POST /v1/friends/requests with a friend link", () => {
  it("sends the link's owner a request", async () => {
    const ada = await createUserWithSession(db, "ada");
    const linus = await createUserWithSession(db, "linus");
    const token = await makeLink(ada.cookie);

    const res = await askByLink(linus.cookie, token);

    expect(res.status).toBe(201);
    expect(await res.json()).toEqual({ status: "pending" });
    expect((await friendsOf(ada.cookie)).incoming.map((f) => f.username)).toEqual(["linus"]);
  });

  it("reaches an owner whose profile is off or hidden: the link is their consent", async () => {
    const ada = await createUserWithSession(db, "ada");
    const grace = await createUserWithSession(db, "grace");
    const linus = await createUserWithSession(db, "linus");
    await setUser(ada.user.id, { profilePublic: false });
    await setUser(grace.user.id, { leaderboardHiddenAt: NOW });
    const adaLink = await makeLink(ada.cookie);
    const graceLink = await makeLink(grace.cookie);

    expect((await askByLink(linus.cookie, adaLink)).status).toBe(201);
    expect((await askByLink(linus.cookie, graceLink)).status).toBe(201);
  });

  it("refuses with 404 for an unknown link, and with 400 for your own", async () => {
    const ada = await createUserWithSession(db, "ada");
    const token = await makeLink(ada.cookie);

    const unknown = await askByLink(ada.cookie, UNKNOWN_TOKEN);
    const own = await askByLink(ada.cookie, token);

    expect(unknown.status).toBe(404);
    expect(own.status).toBe(400);
    expect(((await own.json()) as { error: { code: string } }).error.code).toBe(
      "cannot_friend_self",
    );
  });

  it("counts against the daily limit like a request by name", async () => {
    const ada = await createUserWithSession(db, "ada");
    const linus = await createUserWithSession(db, "linus");
    const token = await makeLink(ada.cookie);
    await setUser(linus.user.id, {
      friendRequestsDay: "2026-11-16",
      friendRequestsSent: FRIEND_REQUESTS_PER_DAY,
    });

    expect((await askByLink(linus.cookie, token)).status).toBe(429);
  });
});

describe("blocking", () => {
  it("ends a friendship and lists the person as blocked", async () => {
    const ada = await createUserWithSession(db, "ada");
    const linus = await createUserWithSession(db, "linus");
    await askByName(ada.cookie, "linus");
    await accept(linus.cookie, "ada");

    const res = await block(ada.cookie, "LINUS");

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ blocked: true });
    expect(await friendsOf(ada.cookie)).toEqual({
      friends: [],
      incoming: [],
      outgoing: [],
      blocked: [{ username: "linus", avatarUrl: null, since: NOW.toISOString() }],
      link: null,
    });
    expect((await friendsOf(linus.cookie)).friends).toEqual([]);
  });

  it("ends a request in either direction", async () => {
    const ada = await createUserWithSession(db, "ada");
    const linus = await createUserWithSession(db, "linus");
    await createUser(db, "grace");
    await askByName(linus.cookie, "ada");
    await askByName(ada.cookie, "grace");

    await block(ada.cookie, "linus");
    await block(ada.cookie, "grace");

    expect(await db.select().from(friendships)).toEqual([]);
  });

  it("stops them asking again, by name or by link, and tells them why (ADR 0027)", async () => {
    const ada = await createUserWithSession(db, "ada");
    const linus = await createUserWithSession(db, "linus");
    const token = await makeLink(ada.cookie);
    await block(ada.cookie, "linus");

    const byName = await askByName(linus.cookie, "ada");
    const byLink = await askByLink(linus.cookie, token);

    const blockedYou = { error: { code: "blocked_you", message: "ada has blocked you" } };
    expect([byName.status, await byName.json()]).toEqual([403, blockedYou]);
    expect([byLink.status, await byLink.json()]).toEqual([403, blockedYou]);
    expect(await db.select().from(friendships)).toEqual([]);
  });

  it("tells you by link that a staff-hidden owner blocked you: a link reaches hidden accounts anyway", async () => {
    const ada = await createUserWithSession(db, "ada");
    const linus = await createUserWithSession(db, "linus");
    const token = await makeLink(ada.cookie);
    await block(ada.cookie, "linus");
    await setUser(ada.user.id, { leaderboardHiddenAt: NOW, leaderboardHiddenReason: "spam" });

    const res = await askByLink(linus.cookie, token);

    expect([res.status, await res.json()]).toEqual([
      403,
      { error: { code: "blocked_you", message: "ada has blocked you" } },
    ]);
  });

  it("never reveals a staff-hidden account through its block: by name it's like nobody's there", async () => {
    const ada = await createUserWithSession(db, "ada");
    const linus = await createUserWithSession(db, "linus");
    await block(ada.cookie, "linus");
    await setUser(ada.user.id, { leaderboardHiddenAt: NOW, leaderboardHiddenReason: "spam" });

    await expectSameAnswer(
      await askByName(linus.cookie, "ada"),
      await askByName(linus.cookie, "nobody"),
    );
  });

  it("refuses with 409 when you ask someone you've blocked, until you unblock them", async () => {
    const ada = await createUserWithSession(db, "ada");
    await createUser(db, "linus");
    await block(ada.cookie, "linus");

    const blocked = await askByName(ada.cookie, "linus");
    await unblock(ada.cookie, "linus");
    const unblocked = await askByName(ada.cookie, "linus");

    expect(blocked.status).toBe(409);
    expect(((await blocked.json()) as { error: { code: string } }).error.code).toBe("blocked");
    expect(unblocked.status).toBe(201);
  });

  it("stores nothing for someone hidden by staff, with nothing between you", async () => {
    const ada = await createUserWithSession(db, "ada");
    const grace = await createUser(db, "grace");
    await setUser(grace.id, { leaderboardHiddenAt: NOW });

    const hidden = await block(ada.cookie, "grace");

    expect(await hidden.json()).toEqual({ blocked: false });
    expect(await db.select().from(friendBlocks)).toEqual([]);
    expect((await friendsOf(ada.cookie)).blocked).toEqual([]);
  });

  it("blocks someone whose profile is off, as their private page shows they're there (ADR 0019)", async () => {
    const ada = await createUserWithSession(db, "ada");
    const ken = await createUser(db, "ken");
    await setUser(ken.id, { profilePublic: false });

    const res = await block(ada.cookie, "ken");

    expect(await res.json()).toEqual({ blocked: true });
    expect((await friendsOf(ada.cookie)).blocked.map((b) => b.username)).toEqual(["ken"]);
  });

  it("does block someone whose profile is off once they've asked you", async () => {
    const ada = await createUserWithSession(db, "ada");
    const ken = await createUserWithSession(db, "ken");
    await setUser(ken.user.id, { profilePublic: false });
    await askByName(ken.cookie, "ada");

    await block(ada.cookie, "ken");

    expect((await friendsOf(ada.cookie)).blocked.map((b) => b.username)).toEqual(["ken"]);
    expect(await db.select().from(friendships)).toEqual([]);
  });

  it("checks your own block first: 409, not 403, after they block you back", async () => {
    const ada = await createUserWithSession(db, "ada");
    const linus = await createUserWithSession(db, "linus");
    await block(ada.cookie, "linus");
    const before = await askByName(ada.cookie, "linus");
    await block(linus.cookie, "ada");

    const after = await askByName(ada.cookie, "linus");

    expect([before.status, after.status]).toEqual([409, 409]);
  });

  it("leaves nothing behind when an accept races a block", async () => {
    const ada = await createUserWithSession(db, "ada");
    const linus = await createUserWithSession(db, "linus");
    await askByName(linus.cookie, "ada");

    await Promise.all([accept(ada.cookie, "linus"), block(linus.cookie, "ada")]);

    expect(await db.select().from(friendships)).toEqual([]);
    expect(await db.select().from(friendBlocks)).toHaveLength(1);
  });

  it("refuses with 400 for a body that names nobody", async () => {
    const ada = await createUserWithSession(db, "ada");

    const emptyName = await block(ada.cookie, "");
    const noTarget = await app().request("/v1/friends/requests", json({}, ada.cookie));

    expect([emptyName.status, noTarget.status]).toEqual([400, 400]);
    expect(((await emptyName.json()) as { error: { code: string } }).error.code).toBe(
      "invalid_request",
    );
    expect(((await noTarget.json()) as { error: { code: string } }).error.code).toBe(
      "invalid_request",
    );
  });

  it("says the block didn't take for someone hidden by staff once nothing is between you", async () => {
    const ada = await createUserWithSession(db, "ada");
    const ken = await createUserWithSession(db, "ken");
    await askByName(ken.cookie, "ada");
    await setUser(ken.user.id, { leaderboardHiddenAt: NOW });
    await app().request("/v1/friends/requests/ken", { method: "DELETE", headers: ada.cookie });

    const res = await block(ada.cookie, "ken");

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ blocked: false });
    expect((await friendsOf(ada.cookie)).blocked).toEqual([]);
  });

  it("answers blocked: false for an unknown name and stores nothing, so it can't find accounts", async () => {
    const ada = await createUserWithSession(db, "ada");

    const res = await block(ada.cookie, "nobody");

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ blocked: false });
    expect((await unblock(ada.cookie, "nobody")).status).toBe(204);
    expect(await db.select().from(friendBlocks)).toEqual([]);
  });

  it("still answers blocked: true when you block again after their profile went off", async () => {
    const ada = await createUserWithSession(db, "ada");
    const ken = await createUser(db, "ken");
    await block(ada.cookie, "ken");
    await setUser(ken.id, { profilePublic: false });

    const res = await block(ada.cookie, "ken");

    expect(await res.json()).toEqual({ blocked: true });
    expect(await db.select().from(friendBlocks)).toHaveLength(1);
  });

  it("changes nothing when you block someone twice", async () => {
    const ada = await createUserWithSession(db, "ada");
    await createUser(db, "linus");

    await block(ada.cookie, "linus");
    const again = await block(ada.cookie, "linus");

    expect(await again.json()).toEqual({ blocked: true });
    expect(await db.select().from(friendBlocks)).toHaveLength(1);
  });

  it("refuses with 400 to block yourself", async () => {
    const ada = await createUserWithSession(db, "ada");

    const res = await block(ada.cookie, "ada");

    expect(res.status).toBe(400);
    expect(((await res.json()) as { error: { code: string } }).error.code).toBe(
      "cannot_block_self",
    );
  });

  it("unblocking brings nothing back: you'd both have to ask again", async () => {
    const ada = await createUserWithSession(db, "ada");
    const linus = await createUserWithSession(db, "linus");
    await askByName(ada.cookie, "linus");
    await accept(linus.cookie, "ada");
    await block(ada.cookie, "linus");

    const res = await unblock(ada.cookie, "linus");

    expect(res.status).toBe(204);
    expect(await friendsOf(ada.cookie)).toEqual({
      friends: [],
      incoming: [],
      outgoing: [],
      blocked: [],
      link: null,
    });
  });

  it("leaves no request behind when one races a block", async () => {
    const ada = await createUserWithSession(db, "ada");
    const linus = await createUserWithSession(db, "linus");

    await Promise.all([askByName(linus.cookie, "ada"), block(ada.cookie, "linus")]);

    expect(await db.select().from(friendships)).toEqual([]);
    expect(await db.select().from(friendBlocks)).toHaveLength(1);
  });
});

describe("friend links and blocks need a browser session", () => {
  it("answers 401 with no session at all", async () => {
    const statuses = [
      (await app().request("/v1/me/friend-link", { method: "POST" })).status,
      (await app().request("/v1/me/friend-link", { method: "DELETE" })).status,
      (await resolve({}, UNKNOWN_TOKEN)).status,
      (await block({}, "linus")).status,
      (await unblock({}, "linus")).status,
    ];

    expect(statuses).toEqual([401, 401, 401, 401, 401]);
  });

  it("answers 401 to an API key on every endpoint", async () => {
    const { auth } = await createUserWithKey(db, "ada");

    const statuses = [
      (await app().request("/v1/me/friend-link", { method: "POST", headers: auth })).status,
      (await app().request("/v1/me/friend-link", { method: "DELETE", headers: auth })).status,
      (await resolve(auth, UNKNOWN_TOKEN)).status,
      (await block(auth, "linus")).status,
      (await unblock(auth, "linus")).status,
    ];

    expect(statuses).toEqual([401, 401, 401, 401, 401]);
  });
});

describe("blocks and the account", () => {
  it("puts when you made your friend link in your data export, never the link", async () => {
    const ada = await createUserWithSession(db, "ada");
    const token = await makeLink(ada.cookie);

    const res = await app().request("/v1/me/export", { headers: ada.cookie });
    const text = await res.text();

    expect(accountExportSchema.parse(JSON.parse(text)).user.friendLinkCreatedAt).toBe(
      NOW.toISOString(),
    );
    expect(text).not.toContain(token);
    expect(text).not.toContain(sha256(token));
  });

  it("puts the people you've blocked in your data export", async () => {
    const ada = await createUserWithSession(db, "ada");
    await createUser(db, "linus");
    await block(ada.cookie, "linus");

    const res = await app().request("/v1/me/export", { headers: ada.cookie });

    expect(accountExportSchema.parse(await res.json()).blocked).toEqual([
      { username: "linus", since: NOW.toISOString() },
    ]);
  });

  it("deletes blocks on both sides with either account", async () => {
    const ada = await createUserWithSession(db, "ada");
    const linus = await createUserWithSession(db, "linus");
    await block(ada.cookie, "linus");
    await block(linus.cookie, "ada");

    await app().request("/v1/me", {
      method: "DELETE",
      headers: { "Content-Type": "application/json", ...ada.cookie },
      body: JSON.stringify({ confirm: "ada" }),
    });

    expect(await db.select().from(friendBlocks)).toEqual([]);
  });
});
