import { meBadgesResponseSchema } from "@forkyou/shared";
import { and, eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { userBadges } from "../src/db/schema.js";
import {
  codedAt,
  createUserWithKey,
  createUserWithSession,
  json,
  makeApp,
  NOW,
  setupTestDb,
} from "./helpers.js";

const db = setupTestDb();

const getBadges = async (headers: Record<string, string>) => {
  const res = await makeApp(db).request("/v1/me/badges", { headers });
  return { status: res.status, body: meBadgesResponseSchema.parse(await res.json()) };
};

const progressOf = (body: { progress: { badge: string }[] }, badge: string) =>
  body.progress.find((p) => p.badge === badge);

describe("GET /v1/me/badges", () => {
  it("lists earned tiers, not yet seen, and progress on every badge", async () => {
    const { user, cookie } = await createUserWithSession(db, "ada");
    // Only this week, which isn't ranked yet, so no rank badges come with it.
    await codedAt(db, user.id, "2026-11-16T08:00:00.000Z", 60);
    await codedAt(db, user.id, "2026-11-16T10:00:00.000Z", 30);
    await db
      .insert(userBadges)
      .values({ userId: user.id, badge: "seedling", tier: 1, earnedAt: NOW });

    const { status, body } = await getBadges(cookie);

    expect(status).toBe(200);
    expect(body.earned).toEqual([
      { badge: "seedling", tier: 1, earnedAt: NOW.toISOString(), seen: false },
    ]);
    expect(body.progress).toHaveLength(20);
    expect(progressOf(body, "spark")).toEqual({ badge: "spark", value: 1, next: 3 });
    expect(progressOf(body, "branching-out")).toEqual({
      badge: "branching-out",
      value: 1.5,
      next: 10,
    });
  });

  it("shows progress towards the next tier, and null once every tier is earned", async () => {
    const { user, cookie } = await createUserWithSession(db);
    await codedAt(db, user.id, "2026-11-16T00:00:00.000Z", 12 * 60);

    const { body } = await getBadges(cookie);

    expect(progressOf(body, "marathon")).toEqual({ badge: "marathon", value: 12, next: null });
    expect(progressOf(body, "seedling")).toEqual({ badge: "seedling", value: 12, next: null });
  });

  it("counts weeks on the board for the rank badges", async () => {
    const { user, cookie } = await createUserWithSession(db);
    await codedAt(db, user.id, "2026-11-10T09:00:00.000Z", 60);

    const { body } = await getBadges(cookie);

    expect(progressOf(body, "top-10")).toEqual({ badge: "top-10", value: 1, next: 10 });
    expect(progressOf(body, "champion")).toEqual({ badge: "champion", value: 1, next: null });
    expect(body.earned.map((e) => e.badge)).toContain("champion");
  });

  it("works with an API key too", async () => {
    const { auth } = await createUserWithKey(db);

    expect((await getBadges(auth)).status).toBe(200);
  });

  it("needs an API key or a signed-in session", async () => {
    expect((await makeApp(db).request("/v1/me/badges")).status).toBe(401);
  });
});

describe("POST /v1/me/badges/seen", () => {
  const seenAt = async (userId: string, badge: string) =>
    (
      await db
        .select({ seenAt: userBadges.seenAt })
        .from(userBadges)
        .where(and(eq(userBadges.userId, userId), eq(userBadges.badge, badge)))
    )[0]?.seenAt;

  it("marks the tiers the web celebrated, and only those", async () => {
    const { user, cookie } = await createUserWithSession(db);
    await db.insert(userBadges).values([
      { userId: user.id, badge: "seedling", tier: 1, earnedAt: NOW },
      { userId: user.id, badge: "spark", tier: 1, earnedAt: NOW },
    ]);

    const res = await makeApp(db).request(
      "/v1/me/badges/seen",
      json({ tiers: [{ badge: "seedling", tier: 1 }] }, cookie),
    );

    expect(res.status).toBe(204);
    expect(await seenAt(user.id, "seedling")).toEqual(NOW);
    expect(await seenAt(user.id, "spark")).toBeNull();
  });

  it("keeps the first time a tier was seen", async () => {
    const { user, cookie } = await createUserWithSession(db);
    const earlier = new Date("2026-11-01T00:00:00.000Z");
    await db
      .insert(userBadges)
      .values({ userId: user.id, badge: "seedling", tier: 1, earnedAt: earlier, seenAt: earlier });

    await makeApp(db).request(
      "/v1/me/badges/seen",
      json({ tiers: [{ badge: "seedling", tier: 1 }] }, cookie),
    );

    expect(await seenAt(user.id, "seedling")).toEqual(earlier);
  });

  it("rejects a badge that isn't in the catalogue", async () => {
    const { cookie } = await createUserWithSession(db);

    const res = await makeApp(db).request(
      "/v1/me/badges/seen",
      json({ tiers: [{ badge: "wizard", tier: 1 }] }, cookie),
    );

    expect(res.status).toBe(400);
    expect(((await res.json()) as { error: { code: string } }).error.code).toBe("invalid_request");
  });

  it("is for the web only, not API keys", async () => {
    const { auth } = await createUserWithKey(db);

    const res = await makeApp(db).request(
      "/v1/me/badges/seen",
      json({ tiers: [{ badge: "seedling", tier: 1 }] }, auth),
    );

    expect(res.status).toBe(401);
  });
});
