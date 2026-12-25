import { randomUUID } from "node:crypto";
import {
  friendStatusSchema,
  friendsBoardResponseSchema,
  LEADERBOARD_SIZE,
  leaderboardResponseSchema,
  publicProfileSchema,
} from "@forkyou/shared";
import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { userBadges, users } from "../src/db/schema.js";
import { TtlCache } from "../src/lib/cache.js";
import { bestTiers, getFriendsBoard } from "../src/services/leaderboard.js";
import { recordPresence } from "../src/services/presence.js";
import {
  codedAt,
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

const app = () => makeApp(db);

/** Makes `a` and `b` friends through the API, as people do. */
async function befriend(
  a: { cookie: Headers },
  b: { cookie: Headers; user: { username: string } },
  aName: string,
) {
  await app().request("/v1/friends/requests", json({ username: b.user.username }, a.cookie));
  await app().request(`/v1/friends/requests/${aName}/accept`, {
    method: "POST",
    headers: b.cookie,
  });
}

/** `minutes` of coding this morning, three hours before NOW. */
const codedToday = (userId: string, minutes: number, language = "typescript") =>
  codedAt(db, userId, "2026-11-16T09:00:00.000Z", minutes, language);

async function board(cookie: Headers, range = "day") {
  const res = await app().request(`/v1/leaderboard/friends?range=${range}`, { headers: cookie });
  return friendsBoardResponseSchema.parse(await res.json());
}

const names = (b: { entries: { username: string }[] }) => b.entries.map((e) => e.username);

const setUser = (id: string, values: Partial<typeof users.$inferInsert>) =>
  db.update(users).set(values).where(eq(users.id, id));

describe("GET /v1/leaderboard/friends", () => {
  it("ranks you and your friends by time, and nobody else", async () => {
    const ada = await createUserWithSession(db, "ada");
    const linus = await createUserWithSession(db, "linus");
    const grace = await createUserWithSession(db, "grace");
    const ken = await createUser(db, "ken");
    await befriend(ada, linus, "ada");
    await befriend(ada, grace, "ada");
    await codedToday(ada.user.id, 60);
    await codedToday(linus.user.id, 90, "rust");
    await codedToday(grace.user.id, 30);
    await codedToday(ken.id, 120);

    const res = await app().request("/v1/leaderboard/friends?range=day", { headers: ada.cookie });

    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("private, no-store");
    const body = friendsBoardResponseSchema.parse(await res.json());
    expect(body.range).toBe("day");
    expect(body.entries.map((e) => [e.rank, e.username, e.totalSeconds, e.topLanguage])).toEqual([
      [1, "linus", 90 * 60, "rust"],
      [2, "ada", 60 * 60, "typescript"],
      [3, "grace", 30 * 60, "typescript"],
    ]);
  });

  it("gives a friend the same time as the public board does", async () => {
    const ada = await createUserWithSession(db, "ada");
    const linus = await createUserWithSession(db, "linus");
    await befriend(ada, linus, "ada");
    await codedAt(db, linus.user.id, "2026-11-10T09:00:00.000Z", 45);
    await codedToday(linus.user.id, 50);

    const friends = await board(ada.cookie, "week");
    const pub = leaderboardResponseSchema.parse(
      await (await app().request("/v1/leaderboard?range=week")).json(),
    );

    expect(friends.entries[0]?.totalSeconds).toBe(pub.entries[0]?.totalSeconds);
    expect(friends.entries[0]?.totalSeconds).toBe(95 * 60);
  });

  it("leaves out pending requests and people with no time in the window", async () => {
    const ada = await createUserWithSession(db, "ada");
    const linus = await createUserWithSession(db, "linus");
    await createUserWithSession(db, "grace");
    await befriend(ada, linus, "ada");
    await app().request("/v1/friends/requests", json({ username: "grace" }, ada.cookie));
    await codedToday(ada.user.id, 30);

    expect(names(await board(ada.cookie))).toEqual(["ada"]);
  });

  it("includes a friend however far down the public board, with no top-100 cut", async () => {
    const ada = await createUserWithSession(db, "ada");
    const linus = await createUserWithSession(db, "linus");
    await befriend(ada, linus, "ada");
    for (let i = 0; i < LEADERBOARD_SIZE; i++) {
      const u = await createUser(db, `dev${String(i).padStart(3, "0")}`);
      await codedToday(u.id, 30);
    }
    await codedToday(linus.user.id, 15);

    const pub = leaderboardResponseSchema.parse(
      await (await app().request("/v1/leaderboard?range=day")).json(),
    );
    const friends = await board(ada.cookie);

    expect(pub.entries.map((e) => e.username)).not.toContain("linus");
    expect(names(friends)).toEqual(["linus"]);
  });

  it("leaves out a friend staff have hidden, but you always see yourself", async () => {
    const ada = await createUserWithSession(db, "ada");
    const linus = await createUserWithSession(db, "linus");
    await befriend(ada, linus, "ada");
    await codedToday(ada.user.id, 30);
    await codedToday(linus.user.id, 60);
    await setUser(linus.user.id, { leaderboardHiddenAt: NOW });

    expect(names(await board(ada.cookie))).toEqual(["ada"]);
    expect(names(await board(linus.cookie))).toEqual(["linus", "ada"]);
  });

  it("links every row, yours too when it's off: it leads to your private page (ADR 0028)", async () => {
    const ada = await createUserWithSession(db, "ada");
    const linus = await createUserWithSession(db, "linus");
    await befriend(ada, linus, "ada");
    await codedToday(ada.user.id, 30);
    await codedToday(linus.user.id, 60);
    await setUser(linus.user.id, { profilePublic: false });
    await setUser(ada.user.id, { profilePublic: false });

    const entries = (await board(ada.cookie)).entries;

    expect(entries.map((e) => [e.username, e.hasProfile])).toEqual([
      ["linus", true],
      ["ada", true],
    ]);
  });

  it("doesn't link your own row while staff hide you, since your profile answers 404 then", async () => {
    const linus = await createUserWithSession(db, "linus");
    await codedToday(linus.user.id, 30);
    await setUser(linus.user.id, { leaderboardHiddenAt: NOW });

    const entries = (await board(linus.cookie)).entries;

    expect(entries.map((e) => [e.username, e.hasProfile])).toEqual([["linus", false]]);
  });

  it("breaks ties in time by username", async () => {
    const ada = await createUserWithSession(db, "ada");
    const linus = await createUserWithSession(db, "linus");
    const grace = await createUserWithSession(db, "grace");
    await befriend(ada, linus, "ada");
    await befriend(ada, grace, "ada");
    await codedToday(ada.user.id, 30);
    await codedToday(linus.user.id, 30);
    await codedToday(grace.user.id, 30);

    expect(names(await board(ada.cookie))).toEqual(["ada", "grace", "linus"]);
  });

  it("drops someone from your board once they remove or block you", async () => {
    const ada = await createUserWithSession(db, "ada");
    const linus = await createUserWithSession(db, "linus");
    const grace = await createUserWithSession(db, "grace");
    await befriend(ada, linus, "ada");
    await befriend(ada, grace, "ada");
    await codedToday(ada.user.id, 30);
    await codedToday(linus.user.id, 60);
    await codedToday(grace.user.id, 90);

    await app().request("/v1/friends/ada", { method: "DELETE", headers: linus.cookie });
    await app().request("/v1/friends/blocks", json({ username: "ada" }, grace.cookie));

    expect(names(await board(ada.cookie))).toEqual(["ada"]);
  });

  it("works with any number of friends: there's no cap (ADR 0028)", async () => {
    const ada = await createUser(db, "ada");
    await codedToday(ada.id, 30);
    const many = Array.from({ length: 20_000 }, () => randomUUID());

    const result = await getFriendsBoard(db, ada.id, many, "day", NOW);

    expect(result.entries.map((e) => e.username)).toEqual(["ada"]);
  });

  it("reads the badges of any number of people: more ids than Postgres allows parameters", async () => {
    const ada = await createUser(db, "ada");
    await db.insert(userBadges).values([
      { userId: ada.id, badge: "spark", tier: 1, earnedAt: NOW },
      { userId: ada.id, badge: "spark", tier: 2, earnedAt: NOW },
    ]);
    const many = [...Array.from({ length: 70_000 }, () => randomUUID()), ada.id];

    const tiers = await bestTiers(db, many);

    expect([...tiers]).toEqual([[ada.id, new Map([["spark", 2]])]]);
  });

  it("shows no movement yet: previousRank is left out", async () => {
    const ada = await createUserWithSession(db, "ada");
    await codedToday(ada.user.id, 30);

    const res = await app().request("/v1/leaderboard/friends?range=day", { headers: ada.cookie });
    const body = (await res.json()) as { entries: Record<string, unknown>[] };

    expect(body.entries[0]).not.toHaveProperty("previousRank");
  });

  it("shows the online dot only for people who show their presence", async () => {
    const ada = await createUserWithSession(db, "ada");
    const linus = await createUserWithSession(db, "linus");
    const grace = await createUserWithSession(db, "grace");
    await befriend(ada, linus, "ada");
    await befriend(ada, grace, "ada");
    await codedToday(linus.user.id, 60);
    await codedToday(grace.user.id, 30);
    await recordPresence(db, linus.user.id, { online: true, language: "rust" }, NOW);
    await recordPresence(db, grace.user.id, { online: true, language: "go" }, NOW);
    await setUser(grace.user.id, { showPresence: false });

    const entries = (await board(ada.cookie)).entries;

    expect(entries.map((e) => [e.username, e.online])).toEqual([
      ["linus", true],
      ["grace", false],
    ]);
  });

  it("refuses with 400 for an unknown range", async () => {
    const ada = await createUserWithSession(db, "ada");

    const res = await app().request("/v1/leaderboard/friends?range=year", { headers: ada.cookie });

    expect(res.status).toBe(400);
  });

  it("needs a browser session: 401 without one, and for an API key", async () => {
    const { auth } = await createUserWithKey(db, "ada");

    expect((await app().request("/v1/leaderboard/friends")).status).toBe(401);
    expect((await app().request("/v1/leaderboard/friends", { headers: auth })).status).toBe(401);
  });
});

describe("GET /v1/users/:username for a friend", () => {
  it("shows a friend their switched-off profile, never cached", async () => {
    const ada = await createUserWithSession(db, "ada");
    const linus = await createUserWithSession(db, "linus");
    await befriend(ada, linus, "ada");
    await setUser(linus.user.id, { profilePublic: false });

    const res = await app().request("/v1/users/LINUS", { headers: ada.cookie });

    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("private, no-store");
    expect(res.headers.get("x-robots-tag")).toBe("noindex");
    expect(publicProfileSchema.parse(await res.json()).username).toBe("linus");
  });

  it("keeps it hidden from everyone else: signed out, a stranger, or someone who only asked", async () => {
    const ada = await createUserWithSession(db, "ada");
    const linus = await createUserWithSession(db, "linus");
    const grace = await createUserWithSession(db, "grace");
    await app().request("/v1/friends/requests", json({ username: "linus" }, grace.cookie));
    await setUser(linus.user.id, { profilePublic: false });
    const unknown = await (await app().request("/v1/users/nobody")).json();

    const signedOut = await app().request("/v1/users/linus");
    const stranger = await app().request("/v1/users/linus", { headers: ada.cookie });
    const asked = await app().request("/v1/users/linus", { headers: grace.cookie });

    expect([signedOut.status, stranger.status, asked.status]).toEqual([404, 404, 404]);
    expect(await stranger.json()).toEqual(unknown);
    expect(await asked.json()).toEqual(unknown);
  });

  it("hides a switched-off profile again from someone who stops being a friend", async () => {
    const ada = await createUserWithSession(db, "ada");
    const linus = await createUserWithSession(db, "linus");
    const grace = await createUserWithSession(db, "grace");
    await befriend(ada, linus, "ada");
    await befriend(ada, grace, "ada");
    await setUser(linus.user.id, { profilePublic: false });
    await setUser(grace.user.id, { profilePublic: false });

    await app().request("/v1/friends/ada", { method: "DELETE", headers: linus.cookie });
    await app().request("/v1/friends/blocks", json({ username: "ada" }, grace.cookie));

    expect((await app().request("/v1/users/linus", { headers: ada.cookie })).status).toBe(404);
    expect((await app().request("/v1/users/grace", { headers: ada.cookie })).status).toBe(404);
  });

  it("sends its 404 with noindex and nothing that would cache it", async () => {
    const ada = await createUserWithSession(db, "ada");
    const linus = await createUser(db, "linus");
    await setUser(linus.id, { profilePublic: false });

    const res = await app().request("/v1/users/linus", { headers: ada.cookie });

    expect(res.status).toBe(404);
    expect(res.headers.get("x-robots-tag")).toBe("noindex");
    expect(res.headers.get("cache-control")).toBeNull();
  });

  it("keeps a friend hidden by staff hidden from friends too", async () => {
    const ada = await createUserWithSession(db, "ada");
    const linus = await createUserWithSession(db, "linus");
    await befriend(ada, linus, "ada");
    await setUser(linus.user.id, { profilePublic: false, leaderboardHiddenAt: NOW });

    expect((await app().request("/v1/users/linus", { headers: ada.cookie })).status).toBe(404);
  });

  it("answers a friend's public profile the same as anyone's, kept private as they're signed in", async () => {
    const ada = await createUserWithSession(db, "ada");
    const linus = await createUserWithSession(db, "linus");
    await befriend(ada, linus, "ada");

    const friend = await app().request("/v1/users/linus", { headers: ada.cookie });
    const anyone = await app().request("/v1/users/linus");

    expect(friend.status).toBe(200);
    expect(await friend.json()).toEqual(await anyone.json());
    // Blocks decide a signed-in answer, so it's never shared.
    expect(friend.headers.get("cache-control")).toBe("private, no-store");
  });

  it("never puts a friend's view in the shared cache for the next visitor", async () => {
    const ada = await createUserWithSession(db, "ada");
    const linus = await createUserWithSession(db, "linus");
    await befriend(ada, linus, "ada");
    await setUser(linus.user.id, { profilePublic: false });
    const cached = makeApp(db, { profileCache: new TtlCache(60_000) });

    const friend = await cached.request("/v1/users/linus", { headers: ada.cookie });
    const next = await cached.request("/v1/users/linus");

    expect([friend.status, next.status]).toEqual([200, 404]);
  });
});

describe("GET /v1/friends/status/:username", () => {
  const status = async (cookie: Headers, username: string) => {
    const res = await app().request(`/v1/friends/status/${username}`, { headers: cookie });
    return friendStatusSchema.parse(await res.json()).status;
  };

  it("says how you're connected, in any case", async () => {
    const ada = await createUserWithSession(db, "ada");
    const linus = await createUserWithSession(db, "linus");
    await createUser(db, "grace");
    await createUser(db, "ken");

    const none = await status(ada.cookie, "LINUS");
    await app().request("/v1/friends/requests", json({ username: "linus" }, ada.cookie));
    const outgoing = await status(ada.cookie, "linus");
    const incoming = await status(linus.cookie, "ada");
    await app().request("/v1/friends/requests/ada/accept", {
      method: "POST",
      headers: linus.cookie,
    });
    const friends = await status(ada.cookie, "linus");
    await app().request("/v1/friends/blocks", json({ username: "ken" }, ada.cookie));
    const blocked = await status(ada.cookie, "ken");
    const self = await status(ada.cookie, "ada");

    expect([none, outgoing, incoming, friends, blocked, self]).toEqual([
      "none",
      "outgoing",
      "incoming",
      "friends",
      "blocked",
      "self",
    ]);
  });

  it("answers none for an unknown name, and blocked_you for someone who blocked you", async () => {
    const ada = await createUserWithSession(db, "ada");
    const linus = await createUserWithSession(db, "linus");
    await app().request("/v1/friends/blocks", json({ username: "ada" }, linus.cookie));

    expect(await status(ada.cookie, "nobody")).toBe("none");
    expect(await status(ada.cookie, "linus")).toBe("blocked_you");
  });

  it("answers none, as for an unknown name, when the account that blocked you is hidden by staff", async () => {
    const ada = await createUserWithSession(db, "ada");
    const linus = await createUserWithSession(db, "linus");
    await app().request("/v1/friends/blocks", json({ username: "ada" }, linus.cookie));
    await setUser(linus.user.id, { leaderboardHiddenAt: NOW, leaderboardHiddenReason: "spam" });

    expect(await status(ada.cookie, "linus")).toBe("none");
  });

  it("needs a browser session", async () => {
    const { auth } = await createUserWithKey(db, "ada");

    expect((await app().request("/v1/friends/status/linus")).status).toBe(401);
    expect((await app().request("/v1/friends/status/linus", { headers: auth })).status).toBe(401);
  });
});
