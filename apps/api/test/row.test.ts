import { accountExportSchema, leaderboardResponseSchema, meResponseSchema } from "@forkyou/shared";
import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { userBadges, users } from "../src/db/schema.js";
import { TtlCache } from "../src/lib/cache.js";
import {
  codedAt,
  createUserWithKey,
  createUserWithSession,
  makeApp,
  NOW,
  setupTestDb,
} from "./helpers.js";

const db = setupTestDb();

const patch = (body: unknown, headers: Record<string, string>) => ({
  method: "PATCH",
  headers: { "Content-Type": "application/json", ...headers },
  body: JSON.stringify(body),
});

async function earned(userId: string, ...tiers: [string, number][]) {
  await db
    .insert(userBadges)
    .values(tiers.map(([badge, tier]) => ({ userId, badge, tier, earnedAt: NOW })));
}

const showMoments = (userId: string) =>
  db.update(users).set({ showMomentBadges: true }).where(eq(users.id, userId));

async function saveRow(cookie: Record<string, string>, body: unknown) {
  const res = await makeApp(db).request("/v1/me/row", patch(body, cookie));
  return { status: res.status, body: (await res.json()) as unknown };
}

async function todaysBoardEntry(username: string) {
  const res = await makeApp(db).request("/v1/leaderboard?range=day");
  const board = leaderboardResponseSchema.parse(await res.json());
  return board.entries.find((e) => e.username === username);
}

describe("PATCH /v1/me/row", () => {
  it("saves a style, a title and pins the user has earned", async () => {
    const { user, cookie } = await createUserWithSession(db, "ada");
    await earned(user.id, ["kindling", 1], ["seedling", 1], ["polyglot", 1], ["polyglot", 2]);

    const { status, body } = await saveRow(cookie, {
      style: "ember",
      title: "streak-keeper",
      pinnedBadges: ["kindling", "polyglot"],
    });

    expect(status).toBe(200);
    expect(meResponseSchema.parse(body).row).toEqual({
      style: "ember",
      title: "streak-keeper",
      pinnedBadges: ["kindling", "polyglot"],
    });
  });

  it("refuses a style the user hasn't unlocked, and says what unlocks it", async () => {
    const { cookie } = await createUserWithSession(db);

    const { status, body } = await saveRow(cookie, { style: "gold" });

    expect(status).toBe(400);
    expect(body).toEqual({
      error: { code: "locked", message: "Earn Top 10 to use the Gold style" },
    });
  });

  it("asks for the tier a title needs", async () => {
    const { user, cookie } = await createUserWithSession(db);
    await earned(user.id, ["top-10", 1]);

    const { body } = await saveRow(cookie, { title: "top-10-regular" });

    expect(body).toEqual({
      error: { code: "locked", message: "Earn Top 10 (tier 2) to use the title “Top-10 regular”" },
    });
  });

  it("refuses a pin the user hasn't earned", async () => {
    const { cookie } = await createUserWithSession(db);

    const { status, body } = await saveRow(cookie, { pinnedBadges: ["champion"] });

    expect(status).toBe(400);
    expect(body).toEqual({
      error: { code: "locked", message: "Earn Champion to use Champion as a pin" },
    });
  });

  it("keeps moment badges private: Night needs them shown", async () => {
    const { user, cookie } = await createUserWithSession(db);
    await earned(user.id, ["night-owl", 1]);

    const hidden = await saveRow(cookie, { style: "night" });
    await showMoments(user.id);
    const shown = await saveRow(cookie, { style: "night" });

    expect(hidden).toEqual({
      status: 400,
      body: {
        error: {
          code: "moment_badges_hidden",
          message:
            "Turn on “Show my moment badges” to use the Night style: it comes from a moment badge",
        },
      },
    });
    expect(shown.status).toBe(200);
  });

  it("keeps moment choices you'd saved when you save again while moment badges are hidden", async () => {
    const { user, cookie } = await createUserWithSession(db, "ada");
    await earned(user.id, ["marathon", 1], ["night-owl", 1], ["spark", 1]);
    await showMoments(user.id);
    await saveRow(cookie, { style: "night", title: "night-owl", pinnedBadges: ["marathon"] });
    await makeApp(db).request("/v1/me/settings", patch({ showMomentBadges: false }, cookie));

    const { status, body } = await saveRow(cookie, {
      style: "night",
      title: "night-owl",
      pinnedBadges: ["marathon", "spark"],
    });

    expect(status).toBe(200);
    expect(meResponseSchema.parse(body).row).toEqual({
      style: "night",
      title: "night-owl",
      pinnedBadges: ["marathon", "spark"],
    });
  });

  it("still refuses a moment title you hadn't saved, even in place of a saved one", async () => {
    const { user, cookie } = await createUserWithSession(db);
    await earned(user.id, ["night-owl", 1], ["early-bird", 1]);
    await showMoments(user.id);
    await saveRow(cookie, { title: "night-owl" });
    await makeApp(db).request("/v1/me/settings", patch({ showMomentBadges: false }, cookie));

    const { status, body } = await saveRow(cookie, { title: "early-bird" });

    expect(status).toBe(400);
    expect(body).toEqual({
      error: {
        code: "moment_badges_hidden",
        message:
          "Turn on “Show my moment badges” to use the title “Early bird”: it comes from a moment badge",
      },
    });
  });

  it("still refuses a moment pin you hadn't saved while moment badges are hidden", async () => {
    const { user, cookie } = await createUserWithSession(db);
    await earned(user.id, ["marathon", 1], ["spark", 1]);
    await saveRow(cookie, { pinnedBadges: ["spark"] });

    const { status, body } = await saveRow(cookie, { pinnedBadges: ["spark", "marathon"] });

    expect(status).toBe(400);
    expect(body).toEqual({
      error: {
        code: "moment_badges_hidden",
        message:
          "Turn on “Show my moment badges” to use Marathon as a pin: it comes from a moment badge",
      },
    });
  });

  it("saves all of a patch or none of it", async () => {
    const { user, cookie } = await createUserWithSession(db);
    await earned(user.id, ["seedling", 1]);

    await saveRow(cookie, { style: "neon", title: "champion" });

    const [row] = await db.select().from(users).where(eq(users.id, user.id));
    expect(row?.rowStyle).toBe("plain");
  });

  it("removes the title with null and unpins with an empty list", async () => {
    const { user, cookie } = await createUserWithSession(db);
    await earned(user.id, ["seedling", 1]);
    await saveRow(cookie, { title: "first-hour-club", pinnedBadges: ["seedling"] });

    const { body } = await saveRow(cookie, { title: null, pinnedBadges: [] });

    expect(meResponseSchema.parse(body).row).toEqual({
      style: "plain",
      title: null,
      pinnedBadges: [],
    });
  });

  it("rejects more than three pins, or the same badge twice", async () => {
    const { cookie } = await createUserWithSession(db);

    const four = await saveRow(cookie, {
      pinnedBadges: ["spark", "kindling", "bonfire", "seedling"],
    });
    const twice = await saveRow(cookie, { pinnedBadges: ["spark", "spark"] });

    expect(four.status).toBe(400);
    expect(twice.status).toBe(400);
  });

  it("is for the web only, not API keys", async () => {
    const { auth } = await createUserWithKey(db);

    const res = await makeApp(db).request("/v1/me/row", patch({ style: "plain" }, auth));

    expect(res.status).toBe(401);
  });
});

describe("GET /v1/leaderboard shows each row", () => {
  it("carries the style, the title and the pins at the best tier earned", async () => {
    const { user, cookie } = await createUserWithSession(db, "ada");
    await codedAt(db, user.id, "2026-11-16T09:00:00.000Z", 60);
    await earned(user.id, ["kindling", 1], ["polyglot", 1], ["polyglot", 2]);
    await saveRow(cookie, { style: "ember", title: "streak-keeper", pinnedBadges: ["polyglot"] });

    expect(await todaysBoardEntry("ada")).toMatchObject({
      style: "ember",
      title: "streak-keeper",
      badges: [{ badge: "polyglot", tier: 2 }],
    });
  });

  it("shows a saved row at once, even while the board is cached", async () => {
    const { user, cookie } = await createUserWithSession(db, "ada");
    await codedAt(db, user.id, "2026-11-16T09:00:00.000Z", 60);
    await earned(user.id, ["kindling", 1]);
    const app = makeApp(db, { leaderboardCache: new TtlCache(60_000) });
    await app.request("/v1/leaderboard?range=day");

    await app.request("/v1/me/row", patch({ style: "ember" }, cookie));
    const res = await app.request("/v1/leaderboard?range=day");
    const board = leaderboardResponseSchema.parse(await res.json());

    expect(board.entries[0]).toMatchObject({ username: "ada", style: "ember" });
  });

  it("shows the plain row for someone who chose nothing", async () => {
    const { user } = await createUserWithSession(db, "ada");
    await codedAt(db, user.id, "2026-11-16T09:00:00.000Z", 60);

    expect(await todaysBoardEntry("ada")).toMatchObject({
      style: "plain",
      title: null,
      badges: [],
    });
  });

  it("leaves out moment choices once moment badges are hidden, but remembers them", async () => {
    const { user, cookie } = await createUserWithSession(db, "ada");
    await codedAt(db, user.id, "2026-11-16T09:00:00.000Z", 60);
    await earned(user.id, ["night-owl", 1], ["seedling", 1]);
    await showMoments(user.id);
    await saveRow(cookie, {
      style: "night",
      title: "night-owl",
      pinnedBadges: ["night-owl", "seedling"],
    });

    await makeApp(db).request("/v1/me/settings", patch({ showMomentBadges: false }, cookie));

    expect(await todaysBoardEntry("ada")).toMatchObject({
      style: "plain",
      title: null,
      badges: [{ badge: "seedling", tier: 1 }],
    });
    const me = meResponseSchema.parse(
      await (await makeApp(db).request("/v1/me", { headers: cookie })).json(),
    );
    expect(me.row.style).toBe("night");
  });
});

describe("GET /v1/me/export", () => {
  it("includes the row you chose", async () => {
    const { user, cookie } = await createUserWithSession(db);
    await earned(user.id, ["seedling", 1]);
    await saveRow(cookie, { style: "neon" });

    const body = accountExportSchema.parse(
      await (await makeApp(db).request("/v1/me/export", { headers: cookie })).json(),
    );

    expect(body.user.row).toEqual({ style: "neon", title: null, pinnedBadges: [] });
  });
});
