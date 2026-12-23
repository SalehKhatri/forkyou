/**
 * Times the busy service functions on a database seeded by seed.sql and heavy-user.sql, at fixed
 * moments, so two builds compare on the same work. `pnpm perf:bench` (scripts/perf/perf-bench.mjs)
 * runs it inside each build's tools image; by hand, against the throwaway stack only:
 *
 *   DATABASE_URL=postgres://forkyou:forkyou@localhost:5434/forkyou_v2 \
 *     pnpm --filter @forkyou/api exec tsx scripts/load/queries.ts
 *
 * The moments are yesterday (UTC) at 00:00:00.000, 00:30, 12:00 and 18:00: the seed's busy hours
 * are 09:00 to 16:30, so 12:00 is the slowest and midnight the edge of a day. Yesterday, not today,
 * so the load test's own uploads never land in a window. Each entry runs WARMUP times, then RUNS
 * timed; JIT is off for the session (docs/performance.md → How we measure). `covers` names the
 * endpoint an entry stands for: perf-bench counts those endpoints as measured.
 *
 * Prints one line, `PERF_JSON {…}`, with every run's milliseconds.
 */
import { eq, sql } from "drizzle-orm";
import { createDb, type Db } from "../../src/db/client.js";
import { users } from "../../src/db/schema.js";
import { awardBadgesForUpload, getMyBadges } from "../../src/services/badges.js";
import { friendIds } from "../../src/services/friends.js";
import { getFriendsBoard, getLeaderboard } from "../../src/services/leaderboard.js";
import { listOnlineUsers } from "../../src/services/presence.js";
import {
  getPrivateProfile,
  getProfileForFriend,
  getPublicProfile,
} from "../../src/services/profile.js";
import { weekStart } from "../../src/services/rank-badges.js";
import { getTodaySeconds, getUserStats } from "../../src/services/stats.js";

const WARMUP = 5;
const RUNS = 50;
const RANGES = ["day", "week", "month"] as const;

type Entry = { name: string; covers: string; at: string; run: () => Promise<unknown> };

const url = process.env.DATABASE_URL;
if (!url) throw new Error("Set DATABASE_URL to the throwaway load-test database.");
// postgres.js passes unknown URL parameters to the server as settings: this turns JIT off.
const { db, close } = createDb(`${url}${url.includes("?") ? "&" : "?"}jit=off`);

async function userByName(d: Db, username: string) {
  const [user] = await d.select().from(users).where(eq(users.username, username)).limit(1);
  if (!user) throw new Error(`No user "${username}": seed with seed.sql and heavy-user.sql first.`);
  return user;
}

const today = new Date();
const yesterday = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate() - 1);
const moment = (hhmm: string) => {
  const [h = 0, m = 0] = hhmm.split(":").map(Number);
  return { label: hhmm, now: new Date(yesterday + (h * 60 + m) * 60_000) };
};
const MOMENTS = ["00:00", "00:30", "12:00", "18:00"].map(moment);
const NOON = moment("12:00");

const heavy = await userByName(db, "heavy");
const typical = await userByName(db, "load3");
// load9 is friends with load10, whose profile is switched off (seed.sql): the uncached friend view.
const viewer = await userByName(db, "load9");
// Friends boards of about 10, about 207 and 1,999 friends (seed.sql).
const groups = await Promise.all(
  [
    ["~10", "load2"],
    ["~207", "load100"],
    ["1999", "load1"],
  ].map(async ([size, name]) => ({ size, user: await userByName(db, name ?? "") })),
);
const boardsAtNoon = {
  day: await getLeaderboard(db, "day", NOON.now),
  week: await getLeaderboard(db, "week", NOON.now),
  month: await getLeaderboard(db, "month", NOON.now),
};
const noRanks = { countedBefore: weekStart(NOON.now), weeks: {} };

const entries: Entry[] = [];
for (const { label, now } of MOMENTS) {
  for (const range of RANGES)
    entries.push({
      name: `leaderboard ${range}`,
      covers: "GET /v1/leaderboard",
      at: label,
      run: () => getLeaderboard(db, range, now),
    });
  for (const { size, user } of groups)
    entries.push({
      name: `friends board ${size}`,
      covers: "GET /v1/leaderboard/friends",
      at: label,
      run: async () => getFriendsBoard(db, user.id, await friendIds(db, user.id), "week", now),
    });
  entries.push({
    name: "today, heavy user",
    covers: "GET /v1/me/today",
    at: label,
    run: () => getTodaySeconds(db, heavy.id, "UTC", now),
  });
}
for (const range of ["7d", "30d", "365d"] as const) {
  entries.push({
    name: `stats ${range}, heavy user`,
    covers: "GET /v1/me/stats",
    at: NOON.label,
    run: () => getUserStats(db, heavy.id, { range, tz: "UTC" }, NOON.now),
  });
  entries.push({
    name: `stats ${range} streak=false, heavy user`,
    covers: "GET /v1/me/stats",
    at: NOON.label,
    run: () => getUserStats(db, heavy.id, { range, tz: "UTC", streak: false }, NOON.now),
  });
}
entries.push(
  {
    name: "profile miss",
    covers: "GET /v1/users/:username",
    at: NOON.label,
    run: () => getPublicProfile(db, typical.username, boardsAtNoon, NOON.now),
  },
  {
    name: "profile miss, heavy user",
    covers: "GET /v1/users/:username",
    at: NOON.label,
    run: () => getPublicProfile(db, heavy.username, boardsAtNoon, NOON.now),
  },
  {
    name: "profile, friend's view",
    covers: "GET /v1/users/:username",
    at: NOON.label,
    run: () => getProfileForFriend(db, viewer, "load10", async () => boardsAtNoon, NOON.now),
  },
  {
    name: "private profile",
    covers: "GET /v1/users/:username/private",
    at: NOON.label,
    run: () => getPrivateProfile(db, "load10"),
  },
  {
    name: "badges, heavy user",
    covers: "GET /v1/me/badges",
    at: NOON.label,
    run: () => getMyBadges(db, heavy.id, noRanks, NOON.now),
  },
  {
    name: "badge awards after an upload, heavy user",
    covers: "POST /v1/sessions",
    at: NOON.label,
    run: () =>
      awardBadgesForUpload(
        db,
        heavy.id,
        [{ startedAt: new Date(NOON.now.getTime() - 240_000), durationSeconds: 240 }],
        NOON.now,
      ),
  },
  {
    name: "online list",
    covers: "GET /v1/presence/online",
    at: NOON.label,
    run: () => listOnlineUsers(db, { now: NOON.now }),
  },
);

const results = [];
for (const entry of entries) {
  for (let i = 0; i < WARMUP; i++) await entry.run();
  const ms: number[] = [];
  for (let i = 0; i < RUNS; i++) {
    const started = performance.now();
    await entry.run();
    ms.push(performance.now() - started);
  }
  results.push({ name: entry.name, covers: entry.covers, at: entry.at, ms });
}
const [jit] = await db.execute<{ jit: string }>(sql`show jit`);
await close();
console.log(`PERF_JSON ${JSON.stringify({ jit: jit?.jit ?? "unknown", results })}`);
