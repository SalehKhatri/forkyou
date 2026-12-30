import { describe, expect, it } from "vitest";
import { authSessions, users } from "../src/db/schema.js";
import {
  createAuthSession,
  deleteExpiredAuthSessions,
  upsertGithubUser,
  validateAuthSession,
} from "../src/services/auth.js";
import { createUser, fakeGithub, makeApp, NOW, setupTestDb } from "./helpers.js";

const db = setupTestDb();
const app = makeApp(db);

const cookiesOf = (res: Response) =>
  Object.fromEntries(
    res.headers.getSetCookie().map((c) => {
      const [pair = ""] = c.split(";");
      const [name = "", value = ""] = pair.split("=");
      return [name, value];
    }),
  );

async function login(appUnderTest = app, next?: string) {
  const start = await appUnderTest.request(
    `/auth/github${next === undefined ? "" : `?next=${encodeURIComponent(next)}`}`,
  );
  const cookies = cookiesOf(start);
  const sent = [`fy_oauth_state=${cookies.fy_oauth_state}`];
  if (cookies.fy_oauth_next) sent.push(`fy_oauth_next=${cookies.fy_oauth_next}`);
  return appUnderTest.request(
    `/auth/github/callback?state=${cookies.fy_oauth_state}&code=good-code`,
    { headers: { Cookie: sent.join("; ") } },
  );
}

describe("GitHub login", () => {
  it("redirects to GitHub with a state cookie", async () => {
    const res = await app.request("/auth/github");
    expect(res.status).toBe(302);
    const state = cookiesOf(res).fy_oauth_state;
    expect(state).toBeTruthy();
    expect(res.headers.get("location")).toContain(`state=${state}`);
  });

  it("asks GitHub for its account picker only when you choose a different account", async () => {
    const usual = await app.request("/auth/github");
    const other = await app.request("/auth/github?prompt=select_account");
    const anythingElse = await app.request("/auth/github?prompt=consent");

    expect(usual.headers.get("location")).not.toContain("prompt=");
    expect(other.headers.get("location")).toContain("prompt=select_account");
    expect(anythingElse.headers.get("location")).not.toContain("prompt=");
  });

  /** Signs in once and finishes the welcome step, so later logins go straight where they're sent. */
  async function welcomed() {
    await login();
    await db.update(users).set({ welcomedAt: NOW });
  }

  it("sends a new account to the welcome step first, then on to where it was headed", async () => {
    const fromProfile = await login(app, "/u/ada");
    const fromFriends = await login(app, "/leaderboard?range=week&board=friends");
    const fromNowhere = await login();

    expect(fromProfile.headers.get("location")).toBe(
      "http://localhost:3000/welcome?next=%2Fu%2Fada",
    );
    expect(fromFriends.headers.get("location")).toBe(
      "http://localhost:3000/welcome?next=%2Fleaderboard%3Frange%3Dweek%26board%3Dfriends",
    );
    expect(fromNowhere.headers.get("location")).toBe(
      "http://localhost:3000/welcome?next=%2Fleaderboard",
    );
  });

  it("sends you back to the profile you signed in from", async () => {
    await welcomed();
    const fromProfile = await login(app, "/u/ada");

    expect(fromProfile.headers.get("location")).toBe("http://localhost:3000/u/ada");
  });

  it("ignores any other next, so it can't send you to another site", async () => {
    const tries = [
      "//evil.example",
      "https://evil.example/f/aaaaaaaaaaaaaaaaaaaaaaaaa",
      "/dashboard?x=1",
      "/f/short",
      `/f/${"a".repeat(43)}`,
      "/u/ada/../../evil",
      "/settings/keys",
    ];

    await welcomed();
    const locations = [];
    for (const next of tries) locations.push((await login(app, next)).headers.get("location"));

    expect(locations).toEqual(tries.map(() => "http://localhost:3000/leaderboard"));
  });

  it("rejects a callback whose state doesn't match", async () => {
    const res = await app.request("/auth/github/callback?state=a&code=good-code", {
      headers: { Cookie: "fy_oauth_state=b" },
    });
    expect(res.headers.get("location")).toBe("http://localhost:3000/login?error=state");
  });

  it("redirects with an error when GitHub rejects the code", async () => {
    const start = await app.request("/auth/github");
    const state = cookiesOf(start).fy_oauth_state;
    const res = await app.request(`/auth/github/callback?state=${state}&code=bad`, {
      headers: { Cookie: `fy_oauth_state=${state}` },
    });
    expect(res.headers.get("location")).toBe("http://localhost:3000/login?error=github");
  });

  it("creates the user, sets a session cookie, and the cookie authenticates", async () => {
    const res = await login();
    expect(res.headers.get("location")).toBe("http://localhost:3000/welcome?next=%2Fleaderboard");
    const token = cookiesOf(res).fy_session;
    expect(token).toBeTruthy();
    const me = await app.request("/v1/me", { headers: { Cookie: `fy_session=${token}` } });
    expect(((await me.json()) as { username: string }).username).toBe("octo");
  });

  it("keeps one user per GitHub id when the username changes", async () => {
    await login();
    await login(
      makeApp(db, {
        github: fakeGithub({ githubId: 1, username: "renamed", name: null, avatarUrl: null }),
      }),
    );
    const rows = await db.select().from(users);
    expect(rows.map((u) => u.username)).toEqual(["renamed"]);
  });

  it("lets a new account take a username a stale account still holds", async () => {
    await upsertGithubUser(db, { githubId: 10, username: "taken", name: null, avatarUrl: null });
    const newcomer = await upsertGithubUser(db, {
      githubId: 11,
      username: "taken",
      name: null,
      avatarUrl: null,
    });
    expect(newcomer.username).toBe("taken");
    const stale = await upsertGithubUser(db, {
      githubId: 10,
      username: "renamed-away",
      name: null,
      avatarUrl: null,
    });
    expect(stale.username).toBe("renamed-away");
  });

  it("moves a stale account aside even when its name differs only in case", async () => {
    await upsertGithubUser(db, { githubId: 10, username: "Taken", name: null, avatarUrl: null });

    await upsertGithubUser(db, { githubId: 11, username: "taken", name: null, avatarUrl: null });
    const rows = await db.select({ username: users.username }).from(users).orderBy(users.githubId);

    // GitHub names are unique regardless of case, so only one account may answer to "taken".
    expect(rows.map((u) => u.username)).toEqual(["Taken~10", "taken"]);
  });

  it("logs out by deleting the session", async () => {
    const token = cookiesOf(await login()).fy_session;
    const headers = { Cookie: `fy_session=${token}` };
    expect((await app.request("/auth/logout", { method: "POST", headers })).status).toBe(204);
    expect((await app.request("/v1/me", { headers })).status).toBe(401);
  });

  it("returns 503 when OAuth isn't configured", async () => {
    const res = await makeApp(db, { github: null }).request("/auth/github");
    expect(res.status).toBe(503);
  });
});

describe("deleteExpiredAuthSessions", () => {
  const daysAfterNow = (n: number) => new Date(NOW.getTime() + n * 86_400_000);

  it("deletes every expired login session, for all users, and keeps live ones", async () => {
    const ada = await createUser(db, "ada");
    const linus = await createUser(db, "linus");
    await createAuthSession(db, ada.id, daysAfterNow(-40)); // expired 10 days ago
    await createAuthSession(db, linus.id, daysAfterNow(-31)); // expired 1 day ago
    const live = await createAuthSession(db, ada.id, NOW);

    const deleted = await deleteExpiredAuthSessions(db, NOW);

    expect(deleted).toBe(2);
    const left = await db.select({ userId: authSessions.userId }).from(authSessions);
    expect(left).toEqual([{ userId: ada.id }]);
    expect(await validateAuthSession(db, live.token, NOW)).not.toBeNull();
  });

  it("deletes a session the moment it expires, as validateAuthSession does", async () => {
    const ada = await createUser(db, "ada");
    await createAuthSession(db, ada.id, daysAfterNow(-30)); // expires at NOW

    expect(await deleteExpiredAuthSessions(db, new Date(NOW.getTime() - 1))).toBe(0);
    expect(await deleteExpiredAuthSessions(db, NOW)).toBe(1);
  });
});
