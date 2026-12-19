import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { users } from "../src/db/schema.js";
import { loadEnv } from "../src/env.js";
import {
  createUser,
  createUserWithKey,
  createUserWithSession,
  makeApp,
  setupTestDb,
} from "./helpers.js";

const db = setupTestDb();

/**
 * Every `GET /v1` route that answers the same for everyone. Every other GET is checked as per-user
 * below, so a new per-user route can't miss the header, and a new public one has to be added here.
 * Only GETs are enumerated: they're what a cache would store.
 */
const PUBLIC_ROUTES = [
  "/v1/leaderboard",
  "/v1/presence/online",
  "/v1/users/:username",
  "/v1/users/:username/private",
];

const getRoutes = () => [
  ...new Set(
    makeApp(db)
      .routes.filter((r) => r.method === "GET" && r.path.startsWith("/v1/"))
      .map((r) => r.path),
  ),
];

const perUserRoutes = () => getRoutes().filter((path) => !PUBLIC_ROUTES.includes(path));

describe("Cache-Control", () => {
  it("knows every public GET route, so each other one is checked as per-user below", () => {
    expect(getRoutes()).toEqual(expect.arrayContaining(PUBLIC_ROUTES));
    expect(perUserRoutes().length).toBeGreaterThan(0);
  });

  it("sends private, no-store on every per-user GET's success", async () => {
    // A super admin, so the staff routes answer too; every query has defaults, so none is sent.
    const { user, cookie } = await createUserWithSession(db, "ada");
    await createUser(db, "linus");
    const app = makeApp(db, {
      env: {
        ...loadEnv({ NODE_ENV: "test", DATABASE_URL: "postgres://unused/test" }),
        SUPER_ADMIN_GITHUB_IDS: [user.githubId],
      },
    });
    for (const path of perUserRoutes()) {
      const res = await app.request(path.replace(":username", "linus"), { headers: cookie });
      // The event stream stays open: only its headers matter here.
      await res.body?.cancel();
      expect({ path, status: res.status, cacheControl: res.headers.get("Cache-Control") }).toEqual({
        path,
        status: 200,
        cacheControl: expect.stringMatching(/^private, no-store(, no-transform)?$/),
      });
    }
  });

  it("sends private, no-store with an API key", async () => {
    const { auth } = await createUserWithKey(db);
    const res = await makeApp(db).request("/v1/me", { headers: auth });
    expect(res.status).toBe(200);
    expect(res.headers.get("Cache-Control")).toBe("private, no-store");
  });

  it("sends private, no-store on a refused request too", async () => {
    const res = await makeApp(db).request("/v1/me");
    expect(res.status).toBe(401);
    expect(res.headers.get("Cache-Control")).toBe("private, no-store");
  });

  it("sends private, no-store on writes", async () => {
    const { cookie } = await createUserWithSession(db);
    const res = await makeApp(db).request("/v1/me/settings", {
      method: "PATCH",
      headers: { ...cookie, "Content-Type": "application/json" },
      body: JSON.stringify({ showPresence: false }),
    });
    expect(res.status).toBe(200);
    expect(res.headers.get("Cache-Control")).toBe("private, no-store");
  });

  it("keeps public caching on the board, presence and profiles", async () => {
    await createUser(db, "linus");
    const off = await createUser(db, "grace");
    await db.update(users).set({ profilePublic: false }).where(eq(users.id, off.id));
    const app = makeApp(db);
    const answers = await Promise.all(
      [
        "/v1/leaderboard?range=week",
        "/v1/presence/online",
        "/v1/users/linus",
        "/v1/users/grace/private",
      ].map(async (path) => {
        const res = await app.request(path);
        return { path, status: res.status, cacheControl: res.headers.get("Cache-Control") };
      }),
    );
    expect(answers).toEqual([
      { path: "/v1/leaderboard?range=week", status: 200, cacheControl: "public, max-age=30" },
      { path: "/v1/presence/online", status: 200, cacheControl: "public, max-age=15" },
      { path: "/v1/users/linus", status: 200, cacheControl: "public, max-age=30" },
      { path: "/v1/users/grace/private", status: 200, cacheControl: "public, max-age=30" },
    ]);
  });
});
