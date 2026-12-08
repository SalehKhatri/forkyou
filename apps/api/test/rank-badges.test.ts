import { asc, eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { userBadges } from "../src/db/schema.js";
import { hideFromLeaderboard } from "../src/services/moderation.js";
import { awardRankBadges, weekStart } from "../src/services/rank-badges.js";
import { codedAt, createUser, NOW, setupTestDb } from "./helpers.js";

const db = setupTestDb();

async function badgesOf(userId: string): Promise<string[]> {
  const rows = await db
    .select()
    .from(userBadges)
    .where(eq(userBadges.userId, userId))
    .orderBy(asc(userBadges.badge), asc(userBadges.tier));
  return rows.map((r) => `${r.badge} ${r.tier}`);
}

/** Users who each coded `minutes` on Tuesday 10 November 2026, in the week before NOW's. */
async function lastWeek(...minutes: number[]) {
  const users = [];
  for (const [i, m] of minutes.entries()) {
    const user = await createUser(db, `coder${i + 1}`);
    await codedAt(db, user.id, "2026-11-10T09:00:00.000Z", m);
    users.push(user);
  }
  return users;
}

describe("weekStart", () => {
  it("is the Monday of the UTC week", () => {
    expect(weekStart(NOW)).toBe("2026-11-16");
    expect(weekStart(new Date("2026-11-15T23:59:59.000Z"))).toBe("2026-11-09");
  });
});

describe("awardRankBadges", () => {
  it("awards Champion, Podium and Top 10 by a finished week's ranking", async () => {
    const users = await lastWeek(...Array.from({ length: 11 }, (_, i) => 120 - i * 5));

    await awardRankBadges(db, NOW);

    expect(await badgesOf(users[0]?.id ?? "")).toEqual(["champion 1", "podium 1", "top-10 1"]);
    expect(await badgesOf(users[2]?.id ?? "")).toEqual(["podium 1", "top-10 1"]);
    expect(await badgesOf(users[9]?.id ?? "")).toEqual(["top-10 1"]);
    expect(await badgesOf(users[10]?.id ?? "")).toEqual([]);
  });

  it("breaks a tie by username, like the leaderboard", async () => {
    const [first, second] = await lastWeek(60, 60);

    await awardRankBadges(db, NOW);

    expect(await badgesOf(first?.id ?? "")).toContain("champion 1");
    expect(await badgesOf(second?.id ?? "")).not.toContain("champion 1");
  });

  it("doesn't rank the week that isn't over", async () => {
    const user = await createUser(db);
    await codedAt(db, user.id, "2026-11-16T09:00:00.000Z", 60);

    await awardRankBadges(db, NOW);

    expect(await badgesOf(user.id)).toEqual([]);
  });

  it("leaves hidden accounts out, so the next person takes their place", async () => {
    const [hidden, next] = await lastWeek(120, 60);
    await hideFromLeaderboard(db, "coder1", "scripted uploads", NOW);

    await awardRankBadges(db, NOW);

    expect(await badgesOf(hidden?.id ?? "")).toEqual([]);
    expect(await badgesOf(next?.id ?? "")).toContain("champion 1");
  });

  it("gives Top 10's second tier for ten weeks in the top 10", async () => {
    const user = await createUser(db);
    for (let week = 1; week <= 10; week++) {
      const day = new Date(Date.parse("2026-11-10T09:00:00.000Z") - (week - 1) * 7 * 86_400_000);
      await codedAt(db, user.id, day.toISOString(), 15);
    }

    const { standings } = await awardRankBadges(db, NOW);

    expect(standings.weeks[user.id]).toEqual({ top10: 10, podium: 10, champion: 10 });
    expect(await badgesOf(user.id)).toEqual(["champion 1", "podium 1", "top-10 1", "top-10 2"]);
  });

  it("is safe to run again", async () => {
    await lastWeek(60);
    await awardRankBadges(db, NOW);

    const again = await awardRankBadges(db, NOW);

    expect(again.earned).toBe(0);
  });
});
