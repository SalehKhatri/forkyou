import { readFileSync } from "node:fs";
import { eq } from "drizzle-orm";
import { inspectRoutes } from "hono/dev";
import { describe, expect, it } from "vitest";
import { adminActions, friendBlocks, users } from "../src/db/schema.js";
import { loadEnv } from "../src/env.js";
import { createApiKey } from "../src/services/auth.js";
import {
  createUser,
  createUserWithSession,
  expectSameAnswer,
  json,
  makeApp,
  NOW,
  setupTestDb,
} from "./helpers.js";

/**
 * API rules that must hold for every route, checked against the routes the app serves: a route
 * added without its case fails here, so a rule can't be forgotten.
 */

const db = setupTestDb();
type Headers = Record<string, string>;

const servedRoutes = () =>
  inspectRoutes(makeApp(db))
    .filter((r) => !r.isMiddleware && r.method !== "ALL")
    .map((r) => `${r.method} ${r.path}`);

const hide = (id: string) =>
  db
    .update(users)
    .set({ leaderboardHiddenAt: NOW, leaderboardHiddenReason: "spam" })
    .where(eq(users.id, id));

describe("a username never tells whether an account exists or was hidden (ADR 0030)", () => {
  // Staff routes are left out: staff see hidden accounts by design. The callers here are no one's
  // friends: a hidden account's accepted friends get "not available" (ADR 0030, decision 13).
  const ASK: Record<string, (name: string) => [string, RequestInit]> = {
    "GET /v1/users/:username": (name) => [`/v1/users/${name}`, {}],
    "GET /v1/users/:username/private": (name) => [`/v1/users/${name}/private`, {}],
    "GET /v1/friends/status/:username": (name) => [`/v1/friends/status/${name}`, {}],
    "POST /v1/friends/requests/:username/accept": (name) => [
      `/v1/friends/requests/${name}/accept`,
      { method: "POST" },
    ],
    "DELETE /v1/friends/requests/:username": (name) => [
      `/v1/friends/requests/${name}`,
      { method: "DELETE" },
    ],
    "DELETE /v1/friends/:username": (name) => [`/v1/friends/${name}`, { method: "DELETE" }],
    "DELETE /v1/friends/blocks/:username": (name) => [
      `/v1/friends/blocks/${name}`,
      { method: "DELETE" },
    ],
    "POST /v1/friends/requests (username in the body)": (name) => [
      "/v1/friends/requests",
      json({ username: name }),
    ],
    "POST /v1/friends/blocks (username in the body)": (name) => [
      "/v1/friends/blocks",
      json({ username: name }),
    ],
    "POST /v1/friends/notifications/seen (usernames in the body)": (name) => [
      "/v1/friends/notifications/seen",
      json({ usernames: [name] }),
    ],
  };

  // Only `:username` in a path can be found automatically; a route taking a name in its body or
  // query is added to ASK by hand.
  it("covers every non-staff route with a username in its path", () => {
    const withUsername = servedRoutes().filter(
      (r) => r.includes(":username") && !r.includes("/v1/staff/"),
    );
    const listed = Object.keys(ASK).filter((r) => r.includes(":username"));

    expect(
      listed.sort(),
      "A route taking a username must answer an unknown name and a staff-hidden account alike " +
        "(ADR 0030's public promise): add it to ASK in this file.",
    ).toEqual(withUsername.sort());
  });

  for (const [route, ask] of Object.entries(ASK)) {
    it(`${route}: answers a hidden account, even one switched off or that blocked you, like an unknown name`, async () => {
      const caller = await createUserWithSession(db, "linus");
      const hidden = await createUser(db, "ada");
      const hiddenBlocker = await createUser(db, "grace");
      // A switched-off profile may be revealed (its private page), but never once it's hidden.
      const hiddenOff = await createUser(db, "ken");
      await db.update(users).set({ profilePublic: false }).where(eq(users.id, hiddenOff.id));
      await hide(hiddenOff.id);
      await db
        .insert(friendBlocks)
        .values({ blockerId: hiddenBlocker.id, blockedId: caller.user.id, createdAt: NOW });
      await hide(hidden.id);
      await hide(hiddenBlocker.id);
      const request = (name: string) => {
        const [path, init] = ask(name);
        const headers = { ...(init.headers as Headers | undefined), ...caller.cookie };
        return makeApp(db).request(path, { ...init, headers });
      };

      const unknown = await request("nobody");
      await expectSameAnswer(await request("ada"), unknown.clone());
      await expectSameAnswer(await request("ken"), unknown.clone());
      await expectSameAnswer(await request("grace"), unknown);
    });
  }
});

describe("every staff change is audited (ADR 0024)", () => {
  /** Sets up a target the action can apply to and returns the request; a super admin sends it. */
  const CHANGE: Record<
    string,
    (target: { id: string; username: string }) => Promise<[string, RequestInit]>
  > = {
    "PUT /v1/staff/members/:username": async (t) => [
      `/v1/staff/members/${t.username}`,
      { ...json({ role: "moderator" }), method: "PUT" },
    ],
    "DELETE /v1/staff/members/:username": async (t) => {
      await db.update(users).set({ staffRole: "moderator" }).where(eq(users.id, t.id));
      return [`/v1/staff/members/${t.username}`, { method: "DELETE" }];
    },
    "PUT /v1/staff/users/:username/leaderboard-hidden": async (t) => [
      `/v1/staff/users/${t.username}/leaderboard-hidden`,
      { ...json({ reason: "spam" }), method: "PUT" },
    ],
    "DELETE /v1/staff/users/:username/leaderboard-hidden": async (t) => {
      await hide(t.id);
      return [`/v1/staff/users/${t.username}/leaderboard-hidden`, { method: "DELETE" }];
    },
    "DELETE /v1/staff/users/:username/display-name": async (t) => {
      await db.update(users).set({ displayName: "Somebody" }).where(eq(users.id, t.id));
      return [
        `/v1/staff/users/${t.username}/display-name`,
        { ...json({ reason: "impersonation" }), method: "DELETE" },
      ];
    },
    "POST /v1/staff/users/:username/review-dismiss": async (t) => [
      `/v1/staff/users/${t.username}/review-dismiss`,
      json({}),
    ],
    // With no active key there's nothing to revoke, and nothing is recorded.
    "POST /v1/staff/users/:username/revoke-keys": async (t) => {
      await createApiKey(db, t.id, "laptop");
      return [`/v1/staff/users/${t.username}/revoke-keys`, { method: "POST" }];
    },
  };

  it("covers every staff route that changes something", () => {
    const changes = servedRoutes().filter((r) => r.includes("/v1/staff/") && !r.startsWith("GET "));

    expect(
      Object.keys(CHANGE).sort(),
      "Every staff change must be auditable (ADR 0024): add the route to CHANGE in this file, " +
        "and write its admin_actions row in the same transaction as the change.",
    ).toEqual(changes.sort());
  });

  for (const [route, change] of Object.entries(CHANGE)) {
    it(`${route}: writes one admin_actions row naming who did it and to whom`, async () => {
      const admin = await createUserWithSession(db, "root");
      const target = await createUser(db, "ada");
      const app = makeApp(db, {
        env: {
          ...loadEnv({ NODE_ENV: "test", DATABASE_URL: "postgres://unused/test" }),
          SUPER_ADMIN_GITHUB_IDS: [admin.user.githubId],
        },
      });
      const [path, init] = await change(target);

      const res = await app.request(path, {
        ...init,
        headers: { ...(init.headers as Headers | undefined), ...admin.cookie },
      });
      const rows = await db
        .select({ actor: adminActions.actorId, target: adminActions.targetId })
        .from(adminActions);

      expect(res.status, await res.clone().text()).toBeLessThan(300);
      expect(
        rows,
        "A staff change writes exactly one admin_actions row with who did it and to whom (ADR 0024).",
      ).toEqual([{ actor: admin.user.id, target: target.id }]);
    });
  }
});

describe("the /v1 router only mounts the area routers", () => {
  it("defines no route itself, so each area's endpoints stay in one file of their own", () => {
    const source = readFileSync(new URL("../src/routes/v1.ts", import.meta.url), "utf8");

    expect(
      source.match(/\.(get|post|put|patch|delete|on|all|use)\(/g),
      "Put the route in its area's router in src/routes/v1/ (one file per area): v1.ts only mounts them.",
    ).toBeNull();
  });
});
