import { sessionInputSchema } from "@forkyou/shared";
import { asc, eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { userBadges, users } from "../src/db/schema.js";
import { memoryLogger } from "../src/lib/log.js";
import { awardAllBadges, awardBadgesForUpload } from "../src/services/badges.js";
import { ingestSessions } from "../src/services/ingest.js";
import { createUser, createUserWithKey, json, makeApp, NOW, setupTestDb } from "./helpers.js";

const db = setupTestDb();

const MINUTE = 60_000;

/** Back-to-back sessions of at most 15 minutes from `start` (ISO), for `minutes` in all. */
function sessionsFrom(start: string, minutes: number, language = "typescript") {
  const first = Date.parse(start);
  return Array.from({ length: Math.ceil(minutes / 15) }, (_, i) =>
    sessionInputSchema.parse({
      id: crypto.randomUUID(),
      startedAt: new Date(first + i * 15 * MINUTE).toISOString(),
      durationSeconds: Math.min(15, minutes - i * 15) * 60,
      language,
      editor: "vscode",
    }),
  );
}

/**
 * Codes from `start` for `minutes`, uploaded a minute after the last session ends, and awards
 * badges as the API does after an upload.
 */
async function code(userId: string, start: string, minutes: number, language?: string) {
  const sessions = sessionsFrom(start, minutes, language);
  const uploadedAt = new Date(Date.parse(start) + (minutes + 1) * MINUTE);
  await ingestSessions(db, userId, sessions, uploadedAt);
  const stored = sessions.map((s) => ({
    startedAt: new Date(s.startedAt),
    durationSeconds: s.durationSeconds,
  }));
  return awardBadgesForUpload(db, userId, stored, uploadedAt);
}

/** Stores sessions without awarding anything, as history from before badges existed. */
async function history(userId: string, start: string, minutes: number) {
  const uploadedAt = new Date(Date.parse(start) + (minutes + 1) * MINUTE);
  await ingestSessions(db, userId, sessionsFrom(start, minutes), uploadedAt);
}

async function badgesOf(userId: string): Promise<string[]> {
  const rows = await db
    .select()
    .from(userBadges)
    .where(eq(userBadges.userId, userId))
    .orderBy(asc(userBadges.badge), asc(userBadges.tier));
  return rows.map((r) => `${r.badge} ${r.tier}`);
}

const inZone = (userId: string, timeZone: string) =>
  db.update(users).set({ timeZone }).where(eq(users.id, userId));

describe("POST /v1/sessions awards badges", () => {
  it("awards Seedling once the first hour is stored", async () => {
    const { user, auth } = await createUserWithKey(db, "ada");
    const sessions = sessionsFrom("2026-11-16T10:55:00.000Z", 60);

    const res = await makeApp(db).request("/v1/sessions", json({ sessions }, auth));

    expect(res.status).toBe(200);
    const rows = await db.select().from(userBadges).where(eq(userBadges.userId, user.id));
    expect(rows).toEqual([
      { userId: user.id, badge: "seedling", tier: 1, earnedAt: NOW, seenAt: null },
    ]);
  });

  it("logs how many tiers the upload earned", async () => {
    const { auth } = await createUserWithKey(db, "ada");
    const log = memoryLogger();

    await makeApp(db, { log }).request(
      "/v1/sessions",
      json({ sessions: sessionsFrom("2026-11-16T10:55:00.000Z", 60) }, auth),
    );

    expect(log.lines.find((l) => l.msg === "ingest")).toMatchObject({ badges: 1 });
  });

  it("still stores the upload when awarding fails, and logs why", async () => {
    const { user, auth } = await createUserWithKey(db, "ada");
    // A zone that slipped past validation makes the badge rules throw.
    await inZone(user.id, "Mars/Base");
    const log = memoryLogger();

    const res = await makeApp(db, { log }).request(
      "/v1/sessions",
      json({ sessions: sessionsFrom("2026-11-16T10:55:00.000Z", 60) }, auth),
    );

    expect(res.status).toBe(200);
    expect(((await res.json()) as { accepted: number }).accepted).toBe(4);
    expect(log.lines.find((l) => l.msg === "badge award failed")).toMatchObject({ level: "error" });
    expect(await badgesOf(user.id)).toEqual([]);
  });

  it("awards nothing for an upload that stored nothing", async () => {
    const { user, auth } = await createUserWithKey(db, "ada");
    const sessions = sessionsFrom("2026-11-16T10:55:00.000Z", 60);
    const app = makeApp(db);
    await app.request("/v1/sessions", json({ sessions }, auth));
    await db.delete(userBadges);

    await app.request("/v1/sessions", json({ sessions }, auth));

    expect(await badgesOf(user.id)).toEqual([]);
  });
});

describe("awardBadgesForUpload", () => {
  it("awards Spark on the third day in a row", async () => {
    const user = await createUser(db);

    await code(user.id, "2026-11-14T09:00:00.000Z", 15);
    await code(user.id, "2026-11-15T09:00:00.000Z", 15);
    const earned = await code(user.id, "2026-11-16T09:00:00.000Z", 15);

    expect(earned).toEqual([{ badge: "spark", tier: 1 }]);
  });

  it("notices a new day in a batch whatever order its sessions come in", async () => {
    const user = await createUser(db);
    await code(user.id, "2026-11-14T09:00:00.000Z", 15);
    await code(user.id, "2026-11-15T09:00:00.000Z", 60);
    // One batch, newest first: 45 minutes on the 16th, then 15 more on the 15th.
    const sessions = sessionsFrom("2026-11-15T23:45:00.000Z", 60).reverse();
    const uploadedAt = new Date("2026-11-16T00:46:00.000Z");
    await ingestSessions(db, user.id, sessions, uploadedAt);

    const earned = await awardBadgesForUpload(
      db,
      user.id,
      sessions.map((s) => ({
        startedAt: new Date(s.startedAt),
        durationSeconds: s.durationSeconds,
      })),
      uploadedAt,
    );

    expect(earned).toContainEqual({ badge: "spark", tier: 1 });
  });

  it("counts days in the user's time zone", async () => {
    const tokyo = await createUser(db, "ada");
    const utc = await createUser(db, "linus");
    await inZone(tokyo.id, "Asia/Tokyo");
    // Three UTC days in a row, but in Tokyo: the 14th, the 14th again, and the 16th.
    for (const user of [tokyo, utc]) {
      await code(user.id, "2026-11-13T16:00:00.000Z", 15);
      await code(user.id, "2026-11-14T14:00:00.000Z", 15);
      await code(user.id, "2026-11-15T16:00:00.000Z", 15);
    }

    expect(await badgesOf(tokyo.id)).toEqual([]);
    expect(await badgesOf(utc.id)).toEqual(["spark 1"]);
  });

  it("awards Night owl for five nights with an hour after midnight", async () => {
    const user = await createUser(db);
    for (const day of ["10", "11", "12", "13"])
      await code(user.id, `2026-11-${day}T01:00:00.000Z`, 60);
    expect(await badgesOf(user.id)).not.toContain("night-owl 1");

    await code(user.id, "2026-11-14T01:00:00.000Z", 60);

    expect(await badgesOf(user.id)).toContain("night-owl 1");
  });

  it("counts a night whose hour came in two uploads", async () => {
    const user = await createUser(db);
    for (const day of ["10", "11", "12", "13"])
      await code(user.id, `2026-11-${day}T01:00:00.000Z`, 60);

    await code(user.id, "2026-11-14T01:00:00.000Z", 30);
    expect(await badgesOf(user.id)).not.toContain("night-owl 1");
    await code(user.id, "2026-11-14T01:30:00.000Z", 30);

    expect(await badgesOf(user.id)).toContain("night-owl 1");
  });

  it("doesn't count a night with less than an hour in it", async () => {
    const user = await createUser(db);
    // 04:30 to 05:30: only half an hour is before 05:00.
    for (const day of ["10", "11", "12", "13", "14"]) {
      await code(user.id, `2026-11-${day}T04:30:00.000Z`, 60);
    }

    expect(await badgesOf(user.id)).not.toContain("night-owl 1");
  });

  it("awards Early bird in the user's own morning", async () => {
    const user = await createUser(db);
    await inZone(user.id, "America/New_York");
    // 10:00 UTC is 05:00 in New York in November.
    for (const day of ["10", "11", "12", "13", "14"]) {
      await code(user.id, `2026-11-${day}T10:00:00.000Z`, 60);
    }

    expect(await badgesOf(user.id)).toContain("early-bird 1");
  });

  it("awards Marathon's first tier for six hours in one day", async () => {
    const user = await createUser(db);

    const earned = await code(user.id, "2026-11-16T06:00:00.000Z", 6 * 60);

    expect(earned).toContainEqual({ badge: "marathon", tier: 1 });
    expect(earned).not.toContainEqual({ badge: "marathon", tier: 2 });
  });

  it("awards Polyglot for five languages with an hour each in one week", async () => {
    const user = await createUser(db);
    const languages = ["go", "rust", "python", "typescript"];
    for (const [i, language] of languages.entries()) {
      await code(user.id, `2026-11-1${i}T09:00:00.000Z`, 60, language);
    }
    expect(await badgesOf(user.id)).not.toContain("polyglot 1");

    const earned = await code(user.id, "2026-11-14T09:00:00.000Z", 60, "zig");

    expect(earned).toContainEqual({ badge: "polyglot", tier: 1 });
  });

  it("doesn't count languages from different weeks together", async () => {
    const user = await createUser(db);
    // Sunday the 8th ends one week; Monday the 9th starts the next.
    for (const [day, language] of [
      ["07", "go"],
      ["08", "rust"],
      ["09", "python"],
      ["10", "typescript"],
      ["11", "zig"],
    ]) {
      await code(user.id, `2026-11-${day}T09:00:00.000Z`, 60, language);
    }

    expect(await badgesOf(user.id)).not.toContain("polyglot 1");
  });
});

describe("awardAllBadges", () => {
  it("awards every badge earned in the user's history", async () => {
    const user = await createUser(db);
    // Monday 9 to Sunday 15 November, an hour a day.
    for (const day of ["09", "10", "11", "12", "13", "14", "15"]) {
      await history(user.id, `2026-11-${day}T09:00:00.000Z`, 60);
    }

    const earned = await awardAllBadges(db, user.id, NOW);

    expect(earned).toHaveLength(4);
    expect(await badgesOf(user.id)).toEqual([
      "kindling 1",
      "perfect-week 1",
      "seedling 1",
      "spark 1",
    ]);
  });

  it("is safe to run again", async () => {
    const user = await createUser(db);
    await history(user.id, "2026-11-16T09:00:00.000Z", 60);
    await awardAllBadges(db, user.id, NOW);

    expect(await awardAllBadges(db, user.id, NOW)).toEqual([]);
    expect(await badgesOf(user.id)).toEqual(["seedling 1"]);
  });

  it("awards Anniversary for a year on ForkYou with 100 active days", async () => {
    const user = await createUser(db);
    await db
      .update(users)
      .set({ createdAt: new Date("2025-11-01T00:00:00.000Z") })
      .where(eq(users.id, user.id));
    for (let i = 0; i < 100; i++) {
      await history(
        user.id,
        new Date(Date.parse("2026-01-01T09:00:00.000Z") + i * 86_400_000).toISOString(),
        15,
      );
    }

    await awardAllBadges(db, user.id, NOW);

    expect(await badgesOf(user.id)).toContain("anniversary 1");
  });
});
