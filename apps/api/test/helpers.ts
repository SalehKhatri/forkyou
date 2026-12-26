import { randomUUID } from "node:crypto";
import type { SessionInput } from "@forkyou/shared";
import { sql } from "drizzle-orm";
import { afterAll, beforeEach, expect } from "vitest";
import { createApp } from "../src/app.js";
import type { Deps } from "../src/context.js";
import { createDb } from "../src/db/client.js";
import { loadEnv } from "../src/env.js";
import { TtlCache } from "../src/lib/cache.js";
import { EventHub } from "../src/lib/events.js";
import { memoryLogger } from "../src/lib/log.js";
import { SignupTally } from "../src/lib/signup-tally.js";
import {
  createApiKey,
  createAuthSession,
  type GithubProfile,
  upsertGithubUser,
} from "../src/services/auth.js";
import type { GithubOAuth } from "../src/services/github.js";
import { ingestSessions } from "../src/services/ingest.js";

export const NOW = new Date("2026-11-16T12:00:00.000Z");

/**
 * Compares status, body and every header but the request id: a hidden account must answer exactly
 * like an unknown one, and comparing only the status or the body would miss a telling header.
 */
export async function expectSameAnswer(actual: Response, expected: Response) {
  const headers = (r: Response) =>
    Object.fromEntries([...r.headers].filter(([name]) => name !== "x-request-id"));
  expect(actual.status).toBe(expected.status);
  expect(headers(actual)).toEqual(headers(expected));
  expect(await actual.text()).toBe(await expected.text());
}

/**
 * Asks Postgres rather than guessing a delay, so a race test can release its held transaction once
 * the other side waits on it. Throws after 10 s, so a broken test fails instead of hanging.
 */
export async function untilSomeoneWaitsOnALock(db: Deps["db"], waiting = 1) {
  const giveUpAt = Date.now() + 10_000;
  while (Date.now() < giveUpAt) {
    const [row] = await db.execute<{ n: number }>(sql`
      select count(*)::int as n from pg_stat_activity
      where datname = current_database() and wait_event_type = 'Lock'`);
    if ((row?.n ?? 0) >= waiting) return;
  }
  throw new Error("nothing ever waited on a lock");
}

/** One DB connection per test file; every table is truncated before each test. */
export function setupTestDb() {
  const url = process.env.TEST_DATABASE_URL;
  if (!url) throw new Error("TEST_DATABASE_URL missing");
  const { db, close } = createDb(url);
  beforeEach(async () => {
    await db.execute(
      sql`truncate table admin_actions, daily_stats, coding_sessions, api_keys, auth_sessions, signup_sources, users restart identity cascade`,
    );
  });
  afterAll(close);
  return db;
}

export const fakeGithub = (
  profile: GithubProfile = { githubId: 1, username: "octo", name: "Octo", avatarUrl: null },
): GithubOAuth => ({
  authorizationUrl: (state, options) =>
    new URL(
      `https://github.test/authorize?state=${state}${options?.pickAccount ? "&prompt=select_account" : ""}`,
    ),
  exchangeCode: async (code) => {
    if (code !== "good-code") throw new Error("bad code");
    return profile;
  },
});

export function makeApp(db: Deps["db"], overrides: Partial<Deps> = {}) {
  const deps: Deps = {
    db,
    env: loadEnv({ NODE_ENV: "test", DATABASE_URL: "postgres://unused/test" }),
    github: fakeGithub(),
    // No caching in tests: every request reads the database.
    leaderboardCache: new TtlCache(0, { maxStaleMs: 0 }),
    profileCache: new TtlCache(0, { maxStaleMs: 0 }),
    overviewCache: new TtlCache(0, { maxStaleMs: 0 }),
    reviewQueueCache: new TtlCache(0, { maxStaleMs: 0 }),
    rankCache: new TtlCache(0, { maxStaleMs: 0 }),
    events: new EventHub(),
    eventKeepAliveMs: 25_000,
    eventMaxLifetimeMs: 60 * 60_000,
    signupTally: new SignupTally(memoryLogger()),
    // Quiet by default; pass `log: memoryLogger()` to assert on what's logged.
    log: memoryLogger(),
    now: () => NOW,
    ...overrides,
  };
  return createApp(deps);
}

let githubIds = 1000;
export async function createUser(db: Deps["db"], username = `user${githubIds}`) {
  return upsertGithubUser(db, { githubId: githubIds++, username, name: null, avatarUrl: null });
}

export async function createUserWithKey(db: Deps["db"], username?: string) {
  const user = await createUser(db, username);
  const { key } = await createApiKey(db, user.id, "test");
  return { user, key, auth: { Authorization: `Bearer ${key}` } };
}

export async function createUserWithSession(db: Deps["db"], username?: string) {
  const user = await createUser(db, username);
  const { token } = await createAuthSession(db, user.id, NOW);
  return { user, cookie: { Cookie: `fy_session=${token}` } };
}

/** A session ending `endsMinutesAgo` before NOW. */
export function session(
  overrides: Partial<SessionInput> & { endsMinutesAgo?: number; minutes?: number } = {},
): SessionInput & { id: string } {
  const { endsMinutesAgo = 5, minutes = 10, ...rest } = overrides;
  const start = new Date(NOW.getTime() - (endsMinutesAgo + minutes) * 60_000);
  return {
    id: randomUUID(),
    startedAt: start.toISOString(),
    durationSeconds: minutes * 60,
    language: "typescript",
    editor: "vscode",
    ...rest,
  };
}

export const json = (body: unknown, headers: Record<string, string> = {}) => ({
  method: "POST",
  headers: { "Content-Type": "application/json", ...headers },
  body: JSON.stringify(body),
});

/**
 * Stores `minutes` of coding from `start` (ISO) as back-to-back sessions, uploaded a minute after
 * they end, so history older than the 7-day upload limit can be built up.
 */
export async function codedAt(
  db: Deps["db"],
  userId: string,
  start: string,
  minutes: number,
  language = "typescript",
) {
  const first = Date.parse(start);
  const sessions = Array.from({ length: Math.ceil(minutes / 15) }, (_, i) => ({
    id: randomUUID(),
    startedAt: new Date(first + i * 15 * 60_000).toISOString(),
    durationSeconds: Math.min(15, minutes - i * 15) * 60,
    language,
    editor: "vscode" as const,
    linesAdded: 0,
    linesRemoved: 0,
  }));
  await ingestSessions(db, userId, sessions, new Date(first + (minutes + 1) * 60_000));
}
