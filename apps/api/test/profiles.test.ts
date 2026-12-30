import {
  type LeaderboardRange,
  type LeaderboardResponse,
  leaderboardResponseSchema,
  meResponseSchema,
} from "@forkyou/shared";
import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { friendships, userBadges, users } from "../src/db/schema.js";
import { TtlCache } from "../src/lib/cache.js";
import { getPublicProfile } from "../src/services/profile.js";
import {
  codedAt,
  createUserWithKey,
  createUserWithSession,
  expectSameAnswer,
  json,
  makeApp,
  NOW,
  session,
  setupTestDb,
} from "./helpers.js";

const db = setupTestDb();

const NOT_FOUND = { error: { code: "not_found", message: "User not found" } };

const patch = (body: unknown, headers: Record<string, string>) => ({
  method: "PATCH",
  headers: { "Content-Type": "application/json", ...headers },
  body: JSON.stringify(body),
});

async function profile(username: string, app = makeApp(db)) {
  const res = await app.request(`/v1/users/${username}`);
  return { status: res.status, body: (await res.json()) as unknown };
}

async function upload(auth: Record<string, string>, ...sessions: ReturnType<typeof session>[]) {
  const res = await makeApp(db).request("/v1/sessions", json({ sessions }, auth));
  expect(res.status, JSON.stringify(await res.clone().json())).toBe(200);
}

async function earned(userId: string, ...tiers: [string, number][]) {
  await db
    .insert(userBadges)
    .values(tiers.map(([badge, tier]) => ({ userId, badge, tier, earnedAt: NOW })));
}

/** An app that caches profiles and boards for a minute, as production does for 30 s. */
const cachingApp = () =>
  makeApp(db, { profileCache: new TtlCache(60_000), leaderboardCache: new TtlCache(60_000) });

const setUser = (userId: string, values: Partial<typeof users.$inferInsert>) =>
  db.update(users).set(values).where(eq(users.id, userId));

describe("GET /v1/users/:username", () => {
  it("shows what's public: boards, the week, coding now, the streak, badges and the row", async () => {
    const { user, auth } = await createUserWithKey(db, "ada");
    await upload(
      auth,
      session({ minutes: 15, language: "rust" }),
      session({ endsMinutesAgo: 20, minutes: 15, language: "rust" }),
      // A day ago: in the week, and in the day's board as it stood an hour ago.
      session({ endsMinutesAgo: 60 * 24, minutes: 15, language: "go" }),
    );
    await makeApp(db).request("/v1/presence", json({ online: true, language: "rust" }, auth));
    await earned(user.id, ["kindling", 1], ["seedling", 1], ["seedling", 2]);
    await setUser(user.id, {
      rowStyle: "ember",
      title: "streak-keeper",
      pinnedBadges: ["kindling"],
      avatarUrl: "https://example.com/ada.png",
    });

    const { status, body } = await profile("ada");

    expect(status).toBe(200);
    expect(body).toEqual({
      username: "ada",
      displayName: null,
      avatarUrl: "https://example.com/ada.png",
      boards: [
        { range: "day", rank: 1, totalSeconds: 1800, previousRank: 1 },
        { range: "week", rank: 1, totalSeconds: 2700, previousRank: 1 },
        { range: "month", rank: 1, totalSeconds: 2700, previousRank: 1 },
      ],
      week: { totalSeconds: 2700, topLanguage: "rust" },
      codingNow: { language: "rust" },
      streak: 2,
      badges: [
        { badge: "kindling", tier: 1 },
        { badge: "seedling", tier: 2 },
      ],
      row: { style: "ember", title: "streak-keeper", badges: [{ badge: "kindling", tier: 1 }] },
    });
  });

  it("finds the account whatever the case of the name", async () => {
    await createUserWithKey(db, "Ada");

    const { status, body } = await profile("aDA");

    expect(status).toBe(200);
    expect(body).toMatchObject({ username: "Ada" });
  });

  it("answers an unknown name with 404", async () => {
    expect(await profile("nobody")).toEqual({ status: 404, body: NOT_FOUND });
  });

  it("answers 404 when the profile is switched off: its private page is a separate address", async () => {
    const { user } = await createUserWithKey(db, "ada");
    await setUser(user.id, { profilePublic: false });

    expect(await profile("ada")).toEqual({ status: 404, body: NOT_FOUND });
  });

  it("answers 404, exactly as for an unknown name, for an account hidden by staff", async () => {
    const { user } = await createUserWithKey(db, "ada");
    await setUser(user.id, { leaderboardHiddenAt: NOW, leaderboardHiddenReason: "spam" });

    expect(await profile("ada")).toEqual({ status: 404, body: NOT_FOUND });
  });

  describe("for someone the owner blocked (ADR 0030)", () => {
    const block = (cookie: Record<string, string>, username: string) =>
      makeApp(db).request("/v1/friends/blocks", json({ username }, cookie));
    const asViewer = (path: string, cookie: Record<string, string>, app = makeApp(db)) =>
      app.request(path, { headers: cookie });

    it("hides the profile, answering like an unknown name, even when it's cached", async () => {
      const app = cachingApp();
      const ada = await createUserWithSession(db, "ada");
      const linus = await createUserWithSession(db, "linus");
      await block(ada.cookie, "linus");
      await app.request("/v1/users/ada");

      await expectSameAnswer(
        await asViewer("/v1/users/ada", linus.cookie, app),
        await asViewer("/v1/users/nobody", linus.cookie, app),
      );
    });

    it("gives them the private page saying so, for a public profile or a switched-off one", async () => {
      const ada = await createUserWithSession(db, "ada");
      const grace = await createUserWithSession(db, "grace");
      const linus = await createUserWithSession(db, "linus");
      await block(ada.cookie, "linus");
      await block(grace.cookie, "linus");
      await setUser(grace.user.id, { profilePublic: false });

      const pub = await asViewer("/v1/users/ada/private", linus.cookie);
      const off = await asViewer("/v1/users/grace/private", linus.cookie);

      expect([pub.status, pub.headers.get("cache-control"), await pub.json()]).toEqual([
        200,
        "private, no-store",
        { username: "ada", displayName: null, avatarUrl: null, blockedYou: true },
      ]);
      expect([off.status, await off.json()]).toEqual([
        200,
        { username: "grace", displayName: null, avatarUrl: null, blockedYou: true },
      ]);
    });

    it("never reveals a staff-hidden account through its block", async () => {
      const ada = await createUserWithSession(db, "ada");
      const linus = await createUserWithSession(db, "linus");
      await block(ada.cookie, "linus");
      await setUser(ada.user.id, { leaderboardHiddenAt: NOW, leaderboardHiddenReason: "spam" });

      await expectSameAnswer(
        await asViewer("/v1/users/ada/private", linus.cookie),
        await asViewer("/v1/users/nobody/private", linus.cookie),
      );
      await expectSameAnswer(
        await asViewer("/v1/users/ada", linus.cookie),
        await asViewer("/v1/users/nobody", linus.cookie),
      );
    });

    it("shows your own block first: blocking them back changes nothing you see", async () => {
      const ada = await createUserWithSession(db, "ada");
      const linus = await createUserWithSession(db, "linus");
      await block(linus.cookie, "ada");
      await block(ada.cookie, "linus");

      const res = await asViewer("/v1/users/ada", linus.cookie);
      const status = await asViewer("/v1/friends/status/ada", linus.cookie);

      expect(res.status).toBe(200);
      expect(await status.json()).toEqual({ status: "blocked" });
    });

    it("still shows the owner the profile of someone they blocked", async () => {
      const ada = await createUserWithSession(db, "ada");
      await createUserWithSession(db, "linus");
      await block(ada.cookie, "linus");

      const res = await asViewer("/v1/users/linus", ada.cookie);

      expect([res.status, ((await res.json()) as { username: string }).username]).toEqual([
        200,
        "linus",
      ]);
    });

    it("keeps signed-in answers out of shared caches, and caches signed-out ones", async () => {
      await createUserWithSession(db, "ada");
      const linus = await createUserWithSession(db, "linus");

      const signedIn = await asViewer("/v1/users/ada", linus.cookie);
      const signedOut = await makeApp(db).request("/v1/users/ada");

      expect(signedIn.headers.get("cache-control")).toBe("private, no-store");
      expect(signedOut.headers.get("cache-control")).toBe("public, max-age=30");
    });
  });

  it("refuses a name longer than GitHub allows", async () => {
    const { status, body } = await profile("a".repeat(40));

    expect(status).toBe(400);
    expect(body).toMatchObject({ error: { code: "invalid_request" } });
  });

  it("asks search engines not to index the data, as the page doesn't", async () => {
    await createUserWithKey(db, "ada");

    const res = await makeApp(db).request("/v1/users/ada");

    expect(res.headers.get("X-Robots-Tag")).toBe("noindex");
    expect(res.headers.get("Cache-Control")).toBe("public, max-age=30");
  });

  it("never shows projects, editors, lines, the GitHub name or the hidden reason", async () => {
    const { user, auth } = await createUserWithKey(db, "ada");
    await upload(
      auth,
      session({
        project: "secret-client-app",
        editor: "vscode",
        linesAdded: 4321,
        linesRemoved: 1234,
      }),
    );
    await setUser(user.id, { name: "Ada Example", timeZone: "Pacific/Auckland" });

    const { body } = await profile("ada");
    const text = JSON.stringify(body);

    expect(Object.keys(body as object).sort()).toEqual([
      "avatarUrl",
      "badges",
      "boards",
      "codingNow",
      "displayName",
      "row",
      "streak",
      "username",
      "week",
    ]);
    for (const secret of ["secret-client-app", "vscode", "4321", "1234", "Ada Example", "Pacific"])
      expect(text).not.toContain(secret);
  });

  it("says they're coding without the language when they hide their language", async () => {
    const { user, auth } = await createUserWithKey(db, "ada");
    await makeApp(db).request("/v1/presence", json({ online: true, language: "rust" }, auth));
    await setUser(user.id, { showLanguage: false });

    expect((await profile("ada")).body).toMatchObject({ codingNow: { language: null } });
  });

  it("doesn't say they're coding when they hide their presence", async () => {
    const { user, auth } = await createUserWithKey(db, "ada");
    await makeApp(db).request("/v1/presence", json({ online: true, language: "rust" }, auth));
    await setUser(user.id, { showPresence: false });

    expect((await profile("ada")).body).toMatchObject({ codingNow: null });
  });

  it("leaves out moment badges, and a row's moment parts, until they show them", async () => {
    const { user } = await createUserWithKey(db, "ada");
    await earned(user.id, ["night-owl", 1], ["seedling", 1]);
    await setUser(user.id, { title: "night-owl", rowStyle: "night", pinnedBadges: ["night-owl"] });

    const hidden = await profile("ada");
    await setUser(user.id, { showMomentBadges: true });
    const shown = await profile("ada");

    expect(hidden.body).toMatchObject({
      badges: [{ badge: "seedling", tier: 1 }],
      row: { style: "plain", title: null, badges: [] },
    });
    expect(shown.body).toMatchObject({
      badges: [
        { badge: "seedling", tier: 1 },
        { badge: "night-owl", tier: 1 },
      ],
      row: { style: "night", title: "night-owl", badges: [{ badge: "night-owl", tier: 1 }] },
    });
  });

  it("counts the streak in their saved time zone, not UTC", async () => {
    const { user } = await createUserWithKey(db, "ada");
    // 10:30 and 11:30 UTC on consecutive days: two days in a row in UTC, but in Auckland (UTC+13)
    // 23:30 on the 15th and 00:30 on the 17th, with the 16th missed.
    await codedAt(db, user.id, "2026-11-15T10:30:00.000Z", 15);
    await codedAt(db, user.id, "2026-11-16T11:30:00.000Z", 15);

    const inUtc = await profile("ada");
    await setUser(user.id, { timeZone: "Pacific/Auckland" });
    const inAuckland = await profile("ada");

    expect(inUtc.body).toMatchObject({ streak: 2 });
    expect(inAuckland.body).toMatchObject({ streak: 1 });
  });

  it("shows the profile switched off at once, even while profiles are cached", async () => {
    const { cookie } = await createUserWithSession(db, "ada");
    const app = cachingApp();
    const before = await profile("ada", app);

    await app.request("/v1/me/settings", patch({ profilePublic: false }, cookie));
    const after = await profile("ada", app);

    expect(before.status).toBe(200);
    expect(after).toEqual({ status: 404, body: NOT_FOUND });
  });

  it("stops showing an account staff hide, even while profiles are cached", async () => {
    await createUserWithKey(db, "ada");
    const mod = await createUserWithSession(db, "mod");
    await setUser(mod.user.id, { staffRole: "moderator" });
    const app = cachingApp();
    const before = await profile("ada", app);

    await app.request("/v1/staff/users/ada/leaderboard-hidden", {
      method: "PUT",
      headers: { "Content-Type": "application/json", ...mod.cookie },
      body: JSON.stringify({ reason: "spam" }),
    });
    const after = await profile("ada", app);

    expect(before.status).toBe(200);
    expect(after).toEqual({ status: 404, body: NOT_FOUND });
  });

  it("stops showing a deleted account, even while profiles are cached", async () => {
    const { cookie } = await createUserWithSession(db, "ada");
    const app = cachingApp();
    const before = await profile("ada", app);

    await app.request("/v1/me", {
      method: "DELETE",
      headers: { "Content-Type": "application/json", ...cookie },
      body: JSON.stringify({ confirm: "ada" }),
    });
    const after = await profile("ada", app);

    expect(before.status).toBe(200);
    expect(after).toEqual({ status: 404, body: NOT_FOUND });
  });
});

describe("getPublicProfile", () => {
  const noBoards = {
    day: { range: "day", entries: [] },
    week: { range: "week", entries: [] },
    month: { range: "month", entries: [] },
  } satisfies Record<LeaderboardRange, LeaderboardResponse>;

  it("adds up the week from their sessions when they're not on the week's board", async () => {
    const { user } = await createUserWithKey(db, "ada");
    await codedAt(db, user.id, "2026-11-14T09:00:00.000Z", 45, "go");
    await codedAt(db, user.id, "2026-11-15T09:00:00.000Z", 30, "rust");
    // Eight days before NOW: outside the week.
    await codedAt(db, user.id, "2026-11-08T11:00:00.000Z", 60, "rust");

    const result = await getPublicProfile(db, "ada", noBoards, NOW);

    expect(result?.boards).toEqual([]);
    expect(result?.week).toEqual({ totalSeconds: 75 * 60, topLanguage: "go" });
  });
});

describe("Public profile setting", () => {
  it("is on by default, and PATCH /v1/me/settings switches it off", async () => {
    const { cookie } = await createUserWithSession(db, "ada");
    const app = makeApp(db);

    const before = meResponseSchema.parse(
      await (await app.request("/v1/me", { headers: cookie })).json(),
    );
    const res = await app.request("/v1/me/settings", patch({ profilePublic: false }, cookie));

    expect(before.profilePublic).toBe(true);
    expect(meResponseSchema.parse(await res.json()).profilePublic).toBe(false);
  });

  it("tells the board which rows have a profile to link to", async () => {
    const ada = await createUserWithKey(db, "ada");
    const linus = await createUserWithKey(db, "linus");
    await upload(ada.auth, session());
    await upload(linus.auth, session({ endsMinutesAgo: 30 }));
    await setUser(linus.user.id, { profilePublic: false });

    const res = await makeApp(db).request("/v1/leaderboard?range=day");
    const board = leaderboardResponseSchema.parse(await res.json());

    // A switched-off profile's row leads to its private page.
    expect(board.entries.map((e) => [e.username, e.hasProfile])).toEqual([
      ["ada", true],
      ["linus", true],
    ]);
  });
});

describe("GET /v1/users/:username/private", () => {
  const privatePage = (username: string, app = makeApp(db)) =>
    app.request(`/v1/users/${username}/private`);

  it("shows only the avatar and username of a switched-off profile, to everyone", async () => {
    const { user } = await createUserWithKey(db, "ada");
    await setUser(user.id, {
      profilePublic: false,
      name: "Ada Lovelace",
      avatarUrl: "https://avatars.githubusercontent.com/u/1",
    });

    const res = await privatePage("ADA");

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      username: "ada",
      displayName: null,
      avatarUrl: "https://avatars.githubusercontent.com/u/1",
    });
    expect(res.headers.get("cache-control")).toBe("public, max-age=30");
    expect(res.headers.get("x-robots-tag")).toBe("noindex");
  });

  it("answers a public profile like an unknown name: its full profile is the page to show", async () => {
    await createUserWithKey(db, "ada");

    const res = await privatePage("ada");

    expect(res.status).toBe(404);
    await expectSameAnswer(res, await privatePage("nobody"));
  });

  it("refuses a name longer than GitHub allows", async () => {
    const res = await privatePage("a".repeat(40));

    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ error: { code: "invalid_request" } });
  });

  it("answers an account hidden by staff exactly like an unknown name, profile on or off", async () => {
    const ada = await createUserWithKey(db, "ada");
    const ken = await createUserWithKey(db, "ken");
    await setUser(ada.user.id, { leaderboardHiddenAt: NOW });
    await setUser(ken.user.id, { leaderboardHiddenAt: NOW, profilePublic: false });

    const hidden = await privatePage("ada");
    const hiddenAndOff = await privatePage("ken");

    expect(hidden.status).toBe(404);
    expect(await hidden.clone().json()).toEqual(NOT_FOUND);
    await expectSameAnswer(hidden, await privatePage("nobody"));
    await expectSameAnswer(hiddenAndOff, await privatePage("nobody"));
  });

  describe("a staff-hidden friend (ADR 0030, decision 13)", () => {
    const link = (x: string, y: string, status: "accepted" | "pending") => {
      const [userA, userB] = [x, y].sort() as [string, string];
      return db.insert(friendships).values({
        userA,
        userB,
        requestedBy: x,
        status,
        acceptedAt: status === "accepted" ? NOW : null,
      });
    };
    const asViewer = (username: string, cookie: Record<string, string>) =>
      makeApp(db).request(`/v1/users/${username}/private`, { headers: cookie });

    it("says only that it isn't available, to an accepted friend, and never caches it", async () => {
      const ada = await createUserWithSession(db, "ada");
      const linus = await createUserWithSession(db, "linus");
      await link(linus.user.id, ada.user.id, "accepted");
      await setUser(ada.user.id, {
        leaderboardHiddenAt: NOW,
        leaderboardHiddenReason: "spam",
        avatarUrl: "https://avatars.githubusercontent.com/u/1",
      });

      const res = await asViewer("ADA", linus.cookie);

      expect([res.status, res.headers.get("cache-control"), await res.json()]).toEqual([
        200,
        "private, no-store",
        {
          username: "ada",
          avatarUrl: "https://avatars.githubusercontent.com/u/1",
          unavailable: true,
        },
      ]);
    });

    it("says the same whether their profile is public or switched off", async () => {
      const ada = await createUserWithSession(db, "ada");
      const linus = await createUserWithSession(db, "linus");
      await link(linus.user.id, ada.user.id, "accepted");
      await setUser(ada.user.id, { leaderboardHiddenAt: NOW, profilePublic: false });

      expect(await (await asViewer("ada", linus.cookie)).json()).toEqual({
        username: "ada",
        avatarUrl: null,
        unavailable: true,
      });
    });

    it("answers like an unknown name to a pending request, either way, and to everyone else", async () => {
      const ada = await createUserWithSession(db, "ada");
      const linus = await createUserWithSession(db, "linus");
      const grace = await createUserWithSession(db, "grace");
      const ken = await createUserWithSession(db, "ken");
      await link(linus.user.id, ada.user.id, "pending");
      await link(ada.user.id, grace.user.id, "pending");
      await setUser(ada.user.id, { leaderboardHiddenAt: NOW });

      for (const cookie of [linus.cookie, grace.cookie, ken.cookie]) {
        await expectSameAnswer(await asViewer("ada", cookie), await asViewer("nobody", cookie));
      }
      await expectSameAnswer(await privatePage("ada"), await privatePage("nobody"));
    });

    it("answers like an unknown name once you're no longer friends: removed or blocked", async () => {
      const ada = await createUserWithSession(db, "ada");
      const linus = await createUserWithSession(db, "linus");
      const grace = await createUserWithSession(db, "grace");
      await link(linus.user.id, ada.user.id, "accepted");
      await link(grace.user.id, ada.user.id, "accepted");
      await makeApp(db).request("/v1/friends/ada", { method: "DELETE", headers: linus.cookie });
      await makeApp(db).request("/v1/friends/blocks", json({ username: "ada" }, grace.cookie));
      await setUser(ada.user.id, { leaderboardHiddenAt: NOW });

      for (const cookie of [linus.cookie, grace.cookie]) {
        await expectSameAnswer(await asViewer("ada", cookie), await asViewer("nobody", cookie));
      }
    });

    it("keeps the full profile route an unknown name for friends too", async () => {
      const ada = await createUserWithSession(db, "ada");
      const linus = await createUserWithSession(db, "linus");
      await link(linus.user.id, ada.user.id, "accepted");
      await setUser(ada.user.id, { leaderboardHiddenAt: NOW });
      const get = (u: string) => makeApp(db).request(`/v1/users/${u}`, { headers: linus.cookie });

      await expectSameAnswer(await get("ada"), await get("nobody"));
    });
  });

  it("shows the private page at once when the profile is switched off, even while cached", async () => {
    const { cookie } = await createUserWithSession(db, "ada");
    const app = cachingApp();
    expect((await privatePage("ada", app)).status).toBe(404);

    await app.request("/v1/me/settings", patch({ profilePublic: false }, cookie));

    expect((await privatePage("ada", app)).status).toBe(200);
  });
});
