import { type AppointableStaffRole, auditPageSchema } from "@forkyou/shared";
import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { friendships, signupSources, users } from "../src/db/schema.js";
import { TtlCache } from "../src/lib/cache.js";
import { codedAt, createUserWithSession, json, makeApp, NOW, setupTestDb } from "./helpers.js";

const db = setupTestDb();

type Headers = Record<string, string>;
const app = () => makeApp(db);
const get = async (path: string, cookie: Headers = {}) => {
  const res = await app().request(path, { headers: cookie });
  return { status: res.status, body: (await res.json()) as Record<string, unknown> };
};
const named = (id: string, displayName: string | null) =>
  db.update(users).set({ displayName }).where(eq(users.id, id));
const coded = (id: string) =>
  codedAt(db, id, new Date(NOW.getTime() - 2 * 3600_000).toISOString(), 30);
const entries = (body: Record<string, unknown>) =>
  body.entries as { username: string; displayName: string | null }[];

async function staff(username: string, role: AppointableStaffRole) {
  const s = await createUserWithSession(db, username);
  await db.update(users).set({ staffRole: role }).where(eq(users.id, s.user.id));
  return s;
}

async function friends(a: string, b: string) {
  const [userA, userB] = [a, b].sort() as [string, string];
  await db
    .insert(friendships)
    .values({ userA, userB, requestedBy: a, status: "accepted", acceptedAt: NOW });
}

describe("display names in public (ADR 0032)", () => {
  it("show on board rows beside the username, and are null for anyone without one", async () => {
    const ada = await createUserWithSession(db, "ada");
    const linus = await createUserWithSession(db, "linus");
    await named(ada.user.id, "Ada Lovelace");
    await coded(ada.user.id);
    await coded(linus.user.id);

    const board = entries((await get("/v1/leaderboard?range=day")).body);

    expect(board.map((e) => [e.username, e.displayName])).toEqual([
      ["ada", "Ada Lovelace"],
      ["linus", null],
    ]);
  });

  it("show on the friends board", async () => {
    const ada = await createUserWithSession(db, "ada");
    const linus = await createUserWithSession(db, "linus");
    await friends(ada.user.id, linus.user.id);
    await named(linus.user.id, "Linus");
    await coded(ada.user.id);
    await coded(linus.user.id);

    const board = entries((await get("/v1/leaderboard/friends?range=day", ada.cookie)).body);

    expect(board.find((e) => e.username === "linus")?.displayName).toBe("Linus");
  });

  it("show on a public profile and a switched-off profile's private page", async () => {
    const ada = await createUserWithSession(db, "ada");
    const grace = await createUserWithSession(db, "grace");
    await named(ada.user.id, "Ada Lovelace");
    await named(grace.user.id, "Grace H.");
    await db.update(users).set({ profilePublic: false }).where(eq(users.id, grace.user.id));

    expect((await get("/v1/users/ada")).body.displayName).toBe("Ada Lovelace");
    expect((await get("/v1/users/grace/private")).body).toEqual({
      username: "grace",
      avatarUrl: null,
      displayName: "Grace H.",
    });
  });

  it("show nowhere for a staff-hidden account, not even to its friends", async () => {
    const ada = await createUserWithSession(db, "ada");
    const linus = await createUserWithSession(db, "linus");
    await friends(ada.user.id, linus.user.id);
    await named(ada.user.id, "Ada Lovelace");
    await coded(ada.user.id);
    await db.update(users).set({ leaderboardHiddenAt: NOW }).where(eq(users.id, ada.user.id));

    const board = entries((await get("/v1/leaderboard?range=day")).body);
    const unavailable = (await get("/v1/users/ada/private", linus.cookie)).body;

    expect(board).toEqual([]);
    expect(unavailable).toEqual({ username: "ada", avatarUrl: null, unavailable: true });
  });
});

describe("DELETE /v1/staff/users/:username/display-name (ADR 0032)", () => {
  const reset = (cookie: Headers, username: string, reason = "Impersonates a maintainer") =>
    app().request(`/v1/staff/users/${username}/display-name`, {
      ...json({ reason }, cookie),
      method: "DELETE",
    });

  it("lets a moderator clear one, with a reason, recorded in the audit log", async () => {
    const mod = await staff("mod", "moderator");
    const ada = await createUserWithSession(db, "ada");
    await named(ada.user.id, "Linus Torvalds");

    const res = await reset(mod.cookie, "ada");

    expect(res.status).toBe(204);
    const [row] = await db.select().from(users).where(eq(users.id, ada.user.id));
    expect(row?.displayName).toBeNull();
    const admin = await staff("boss", "admin");
    const audit = auditPageSchema.parse((await get("/v1/staff/audit", admin.cookie)).body);
    expect(audit.entries[0]).toMatchObject({
      action: "display_name.reset",
      target: "ada",
      details: { reason: "Impersonates a maintainer" },
    });
  });

  it("shows the cleared name gone at once, even from cached boards and profiles", async () => {
    const cached = makeApp(db, {
      leaderboardCache: new TtlCache(60_000),
      profileCache: new TtlCache(60_000),
    });
    const mod = await staff("mod", "moderator");
    const ada = await createUserWithSession(db, "ada");
    await named(ada.user.id, "Ada Lovelace");
    await coded(ada.user.id);
    const read = async (path: string) =>
      (await (await cached.request(path)).json()) as Record<string, unknown>;
    await read("/v1/leaderboard?range=day");
    await read("/v1/users/ada");

    await cached.request("/v1/staff/users/ada/display-name", {
      ...json({ reason: "Impersonates a maintainer" }, mod.cookie),
      method: "DELETE",
    });

    expect(entries(await read("/v1/leaderboard?range=day"))[0]?.displayName).toBeNull();
    expect((await read("/v1/users/ada")).displayName).toBeNull();
  });

  it("refuses with 404 when there's no such account or no name to clear", async () => {
    const mod = await staff("mod", "moderator");
    await createUserWithSession(db, "ada");

    expect((await reset(mod.cookie, "nobody")).status).toBe(404);
    expect((await reset(mod.cookie, "ada")).status).toBe(404);
  });

  it("refuses staff ranked at or above you, and needs a reason", async () => {
    const mod = await staff("mod", "moderator");
    const other = await staff("mod2", "moderator");
    await named(other.user.id, "Mod Two");

    expect((await reset(mod.cookie, "mod2")).status).toBe(403);
    expect((await reset(mod.cookie, "mod2", " ")).status).toBe(400);
  });

  it("is for staff only", async () => {
    const ada = await createUserWithSession(db, "ada");
    const linus = await createUserWithSession(db, "linus");
    await named(linus.user.id, "Linus");

    expect((await reset(ada.cookie, "linus")).status).toBe(403);
    expect((await reset({}, "linus")).status).toBe(401);
  });

  it("shows staff the display name when they look an account up", async () => {
    const mod = await staff("mod", "moderator");
    const ada = await createUserWithSession(db, "ada");
    await named(ada.user.id, "Ada Lovelace");

    const lookup = await get("/v1/staff/users/ada?tz=UTC", mod.cookie);

    expect(lookup.body.displayName).toBe("Ada Lovelace");
  });
});

describe("GET /v1/staff/signup-sources (ADR 0032)", () => {
  it("shows finished months only, newest first, each count rounded down to a multiple of 5", async () => {
    const mod = await staff("mod", "moderator");
    await db.insert(signupSources).values([
      { month: "2026-09-01", source: "github", count: 12 },
      { month: "2026-10-01", source: "github", count: 9 },
      { month: "2026-10-01", source: "reddit", count: 1 },
      { month: "2026-10-01", source: "retired-source", count: 5 },
      // This month is still being counted (NOW is in November), so it isn't shown.
      { month: "2026-11-01", source: "github", count: 5 },
    ]);

    const res = await get("/v1/staff/signup-sources", mod.cookie);

    // github 9 and reddit 1 can't be told apart from github 5 and reddit 0 to 4.
    expect(res.body).toEqual({
      months: [
        { month: "2026-10", counts: { github: 5, reddit: null } },
        { month: "2026-09", counts: { github: 10 } },
      ],
    });
  });

  it("is for staff only", async () => {
    const ada = await createUserWithSession(db, "ada");

    expect((await get("/v1/staff/signup-sources", ada.cookie)).status).toBe(403);
  });
});
