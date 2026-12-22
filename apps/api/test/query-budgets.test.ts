import { afterAll, describe, expect, it } from "vitest";
import { createDb } from "../src/db/client.js";
import { friendships } from "../src/db/schema.js";
import { createApiKey } from "../src/services/auth.js";
import { awardAllBadges } from "../src/services/badges.js";
import {
  codedAt,
  createUser,
  createUserWithSession,
  makeApp,
  NOW,
  setupTestDb,
} from "./helpers.js";

/**
 * Query budgets for the endpoints that read the most (docs/performance.md → How we measure). Each
 * test counts the SQL statements one request sends, with 3 people and again with 30, and expects
 * the same exact number: an N+1 or an extra round trip fails here, in CI, where timings would be
 * noise. The viewer's own history grows between the two counts too (more days, sessions and
 * badges), so a loop over their data is caught as well as one over people. Speed itself is
 * measured by the `perf-bench` agent.
 */

const db = setupTestDb();

const url = process.env.TEST_DATABASE_URL;
if (!url) throw new Error("TEST_DATABASE_URL missing");
let queries = 0;
const counted = createDb(url, {
  onQuery: () => {
    queries++;
  },
});
afterAll(counted.close);

/**
 * The statements one request sends, through an app on the counting connection, and how many board
 * entries it answered with (so a test can't pass by reading an empty board).
 */
async function measure(path: string, headers: Record<string, string>) {
  const app = makeApp(counted.db);
  queries = 0;
  const res = await app.request(path, { headers });
  expect(res.status).toBe(200);
  const body = (await res.json()) as { entries?: unknown[] };
  return { queries, entries: body.entries?.length };
}

/**
 * Adds people who coded this morning and are the viewer's friends, until there are `total`, and
 * gives the viewer a day of coding for each one added, going back from yesterday.
 */
async function growTo(viewerId: string, total: number, have: number) {
  for (let i = have; i < total; i++) {
    const friend = await createUser(db, `coder${i}`);
    await codedAt(db, friend.id, "2026-11-16T09:00:00.000Z", 30 + i);
    const [userA, userB] = [viewerId, friend.id].sort() as [string, string];
    await db.insert(friendships).values({
      userA,
      userB,
      requestedBy: viewerId,
      status: "accepted",
      acceptedAt: new Date("2026-11-01T00:00:00.000Z"),
    });
    const day = new Date(Date.parse("2026-11-15T10:00:00.000Z") - i * 86_400_000);
    await codedAt(db, viewerId, day.toISOString(), 60, i % 2 ? "rust" : "go");
  }
}

// `auth`: how the endpoint's real callers sign in (the extension uses an API key, the web a cookie).
// `entries`: the board's size with 3 people and with 30; undefined where the answer isn't a board.
const ENDPOINTS = [
  {
    name: "the leaderboard",
    path: "/v1/leaderboard?range=day",
    budget: 2,
    auth: "cookie",
    entries: [3, 30],
  },
  {
    name: "today",
    path: "/v1/me/today?tz=UTC",
    budget: 3,
    auth: "key",
    entries: [undefined, undefined],
  },
  {
    name: "a public profile",
    path: "/v1/users/viewer",
    // Signed in: the session, then whether the owner blocked the caller (ADR 0027).
    budget: 11,
    auth: "cookie",
    entries: [undefined, undefined],
  },
  {
    name: "the friends board",
    path: "/v1/leaderboard/friends?range=day",
    budget: 4,
    auth: "cookie",
    entries: [3, 30],
  },
];

describe("query budgets", () => {
  for (const { name, path, budget, auth, entries } of ENDPOINTS) {
    it(`${name} sends ${budget} queries, with 3 people or 30`, async () => {
      const viewer = await createUserWithSession(db, "viewer");
      await codedAt(db, viewer.user.id, "2026-11-16T08:00:00.000Z", 45);
      const { key } = await createApiKey(db, viewer.user.id, "budget");
      const headers = auth === "key" ? { Authorization: `Bearer ${key}` } : viewer.cookie;

      await growTo(viewer.user.id, 3, 1);
      const few = await measure(path, headers);
      await growTo(viewer.user.id, 30, 3);
      const earned = await awardAllBadges(db, viewer.user.id, NOW);
      const many = await measure(path, headers);

      expect(earned).toHaveLength(5); // so the profile has badges to read the second time
      expect({ few, many }).toEqual({
        few: { queries: budget, entries: entries[0] },
        many: { queries: budget, entries: entries[1] },
      });
    });
  }
});
