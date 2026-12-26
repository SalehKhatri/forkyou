import { accountExportSchema, friendsResponseSchema } from "@forkyou/shared";
import { eq, getTableColumns, sql } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { friendBlocks, friendships, users } from "../src/db/schema.js";
import { sha256 } from "../src/lib/crypto.js";
import { oldFriendLinkCreatedAt } from "../src/services/account.js";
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

/** The old link columns, by SQL: the schema no longer names them, and a migration drops them. */
const setOldLink = (id: string, hash: string, createdAt: Date | null = null) =>
  db.execute(
    sql`update users set friend_link_hash = ${hash},
      friend_link_created_at = ${createdAt?.toISOString() ?? null}::timestamptz where id = ${id}`,
  );

const setUser = (id: string, values: Partial<typeof users.$inferInsert>) =>
  db.update(users).set(values).where(eq(users.id, id));

describe("friend links are gone (ADR 0030)", () => {
  it("answers 404 for the old link endpoints", async () => {
    const ada = await createUserWithSession(db, "ada");

    const statuses = [
      (await app().request("/v1/me/friend-link", { method: "POST", headers: ada.cookie })).status,
      (await app().request("/v1/me/friend-link", { method: "DELETE", headers: ada.cookie })).status,
      (
        await app().request(
          "/v1/friends/links/resolve",
          json({ token: "x".repeat(43) }, ada.cookie),
        )
      ).status,
    ];

    expect(statuses).toEqual([404, 404, 404]);
  });

  it("lists no link, even for someone who made one before links went", async () => {
    const ada = await createUserWithSession(db, "ada");
    await setOldLink(ada.user.id, sha256("x".repeat(43)), NOW);

    expect((await friendsOf(ada.cookie)).link).toBeNull();
  });

  it("refuses with 400 a request that brings a link's token instead of a username", async () => {
    const ada = await createUserWithSession(db, "ada");
    const linus = await createUserWithSession(db, "linus");
    await setOldLink(ada.user.id, sha256("x".repeat(43)));

    const res = await app().request(
      "/v1/friends/requests",
      json({ token: "x".repeat(43) }, linus.cookie),
    );

    expect(res.status).toBe(400);
    expect(await db.select().from(friendships)).toEqual([]);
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

  it("stops them asking again and tells them why (ADR 0030)", async () => {
    const ada = await createUserWithSession(db, "ada");
    const linus = await createUserWithSession(db, "linus");
    await block(ada.cookie, "linus");

    const res = await askByName(linus.cookie, "ada");

    expect([res.status, await res.json()]).toEqual([
      403,
      { error: { code: "blocked_you", message: "ada has blocked you" } },
    ]);
    expect(await db.select().from(friendships)).toEqual([]);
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

  it("blocks someone whose profile is off, as their private page shows they're there (ADR 0030)", async () => {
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

describe("blocks need a browser session", () => {
  it("answers 401 with no session at all", async () => {
    const statuses = [(await block({}, "linus")).status, (await unblock({}, "linus")).status];

    expect(statuses).toEqual([401, 401]);
  });

  it("answers 401 to an API key on every endpoint", async () => {
    const { auth } = await createUserWithKey(db, "ada");

    const statuses = [(await block(auth, "linus")).status, (await unblock(auth, "linus")).status];

    expect(statuses).toEqual([401, 401]);
  });
});

describe("blocks and the account", () => {
  it("still puts when you made your old friend link in your data export, never its hash", async () => {
    const ada = await createUserWithSession(db, "ada");
    const hash = sha256("x".repeat(43));
    await setOldLink(ada.user.id, hash, NOW);

    const res = await app().request("/v1/me/export", { headers: ada.cookie });
    const text = await res.text();

    expect(accountExportSchema.parse(JSON.parse(text)).user.friendLinkCreatedAt).toBe(
      NOW.toISOString(),
    );
    expect(text).not.toContain(hash);
  });

  it("reads the old link's date as null once the column is dropped", async () => {
    const ada = await createUserWithSession(db, "ada");
    // Inside a transaction that's rolled back, so the drop leaves nothing in the test database.
    const rollback = new Error("rollback");
    await expect(
      db.transaction(async (tx) => {
        await tx.execute(sql`alter table users drop column friend_link_created_at`);
        expect(await oldFriendLinkCreatedAt(tx, ada.user.id)).toBeNull();
        throw rollback;
      }),
    ).rejects.toBe(rollback);
  });

  it("names the old link columns nowhere in the schema, so the next release can drop them", () => {
    expect(Object.keys(getTableColumns(users))).not.toContain("friendLinkHash");
    expect(Object.keys(getTableColumns(users))).not.toContain("friendLinkCreatedAt");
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
