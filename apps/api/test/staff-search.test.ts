import { staffUserListItemSchema, staffUserSchema } from "@forkyou/shared";
import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { adminActions, users } from "../src/db/schema.js";
import { createApiKey } from "../src/services/auth.js";
import {
  createUser,
  createUserWithKey,
  createUserWithSession,
  makeApp,
  NOW,
  setupTestDb,
} from "./helpers.js";

const db = setupTestDb();
const app = () => makeApp(db);
const list = staffUserListItemSchema.array();

async function staff(username: string, role: "moderator" | "admin") {
  const created = await createUserWithSession(db, username);
  await db.update(users).set({ staffRole: role }).where(eq(users.username, username));
  return created;
}

/** Marks `username` as last seen `minutesAgo` minutes before NOW. */
async function seen(username: string, minutesAgo: number) {
  await db
    .update(users)
    .set({ lastSeenAt: new Date(NOW.getTime() - minutesAgo * 60_000) })
    .where(eq(users.username, username));
}

const search = async (query: string, cookie: { Cookie: string }) => {
  const res = await app().request(`/v1/staff/users${query}`, { headers: cookie });
  return { status: res.status, body: await res.json() };
};

describe("GET /v1/staff/users", () => {
  it("finds accounts ignoring case, names that start with the text first", async () => {
    const { cookie } = await staff("mod", "moderator");
    await createUser(db, "Rook");
    await createUser(db, "brooke");
    await createUser(db, "ada");
    await seen("brooke", 1);
    await seen("Rook", 60);

    const { status, body } = await search("?q=ROO", cookie);

    expect(status).toBe(200);
    expect(list.parse(body).map((u) => u.username)).toEqual(["Rook", "brooke"]);
  });

  it("lists the most recently seen accounts without a query, never-seen ones last", async () => {
    const { cookie } = await staff("mod", "moderator");
    await createUser(db, "ada");
    await createUser(db, "linus");
    await createUser(db, "grace");
    await seen("linus", 5);
    await seen("ada", 30);
    await seen("mod", 90);

    const { body } = await search("", cookie);

    expect(list.parse(body).map((u) => u.username)).toEqual(["linus", "ada", "mod", "grace"]);
  });

  it("says who's staff and who's hidden, and nothing more", async () => {
    const { cookie } = await staff("mod", "moderator");
    await createUser(db, "ada");
    await db.update(users).set({ leaderboardHiddenAt: NOW }).where(eq(users.username, "ada"));
    await seen("ada", 10);

    const { body } = await search("?q=a", cookie);

    expect(body).toEqual([
      {
        username: "ada",
        avatarUrl: null,
        staffRole: null,
        hidden: true,
        lastSeenAt: "2026-11-16T11:50:00.000Z",
      },
    ]);
  });

  it("takes the text literally, so _ and % aren't patterns", async () => {
    const { cookie } = await staff("mod", "moderator");
    await createUser(db, "a_b");
    await createUser(db, "axb");

    const { body } = await search(`?q=${encodeURIComponent("a_")}`, cookie);
    const percent = await search(`?q=${encodeURIComponent("%")}`, cookie);

    expect(list.parse(body).map((u) => u.username)).toEqual(["a_b"]);
    expect(percent.body).toEqual([]);
  });

  it("returns at most `limit` accounts, 50 at the most", async () => {
    const { cookie } = await staff("mod", "moderator");
    await createUser(db, "dev1");
    await createUser(db, "dev2");
    await createUser(db, "dev3");

    const two = await search("?q=dev&limit=2", cookie);
    const tooMany = await search("?limit=51", cookie);

    expect(list.parse(two.body)).toHaveLength(2);
    expect(tooMany.status).toBe(400);
  });

  it("is for staff only, and never with an API key", async () => {
    const { cookie } = await createUserWithSession(db, "ada");
    const { auth } = await createUserWithKey(db, "linus");

    const asUser = await search("", cookie);
    const withKey = await app().request("/v1/staff/users", { headers: auth });

    expect(asUser.status).toBe(403);
    expect(asUser.body).toEqual({
      error: { code: "forbidden", message: "Your account doesn't have access to this" },
    });
    expect(withKey.status).toBe(401);
  });
});

describe("usernames ignore case on every staff route", () => {
  it("looks an account up by any case, answering with its real name", async () => {
    const { cookie } = await staff("mod", "moderator");
    await createUser(db, "Rook");

    const res = await app().request("/v1/staff/users/rOOK", { headers: cookie });

    expect(res.status).toBe(200);
    expect(staffUserSchema.parse(await res.json()).username).toBe("Rook");
  });

  it("hides and shows an account by any case, and records it against the account", async () => {
    const { cookie } = await staff("mod", "moderator");
    const rook = await createUser(db, "Rook");
    const send = (method: string, body?: object) =>
      app().request("/v1/staff/users/ROOK/leaderboard-hidden", {
        method,
        headers: { "Content-Type": "application/json", ...cookie },
        body: body ? JSON.stringify(body) : undefined,
      });

    const hidden = await send("PUT", { reason: "No breaks for 14 hours" });
    const [afterHide] = await db.select().from(users).where(eq(users.id, rook.id));
    const shown = await send("DELETE");
    const [afterShow] = await db.select().from(users).where(eq(users.id, rook.id));
    const actions = await db.select().from(adminActions).where(eq(adminActions.targetId, rook.id));

    expect(hidden.status).toBe(204);
    expect(afterHide?.leaderboardHiddenReason).toBe("No breaks for 14 hours");
    expect(shown.status).toBe(204);
    expect(afterShow?.leaderboardHiddenAt).toBeNull();
    expect(actions.map((a) => a.action).sort()).toEqual(["leaderboard.hide", "leaderboard.show"]);
  });

  it("revokes keys by any case", async () => {
    const { cookie } = await staff("boss", "admin");
    const rook = await createUser(db, "Rook");
    await createApiKey(db, rook.id, "laptop");

    const res = await app().request("/v1/staff/users/rook/revoke-keys", {
      method: "POST",
      headers: cookie,
    });

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ revoked: 1 });
  });

  it("still answers 404 for a name nobody has", async () => {
    const { cookie } = await staff("mod", "moderator");

    const res = await app().request("/v1/staff/users/Nobody", { headers: cookie });

    expect(res.status).toBe(404);
  });
});
