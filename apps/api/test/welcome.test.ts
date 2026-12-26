import { accountExportSchema, HEARD_FROM_WINDOW_MS, meResponseSchema } from "@forkyou/shared";
import { eq, sql } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { createDb } from "../src/db/client.js";
import { signupSources, users } from "../src/db/schema.js";
import { memoryLogger } from "../src/lib/log.js";
import { SIGNUP_TALLY_BATCH, SignupTally } from "../src/lib/signup-tally.js";
import { upsertGithubUser } from "../src/services/auth.js";
import {
  createUserWithKey,
  createUserWithSession,
  json,
  makeApp,
  NOW,
  setupTestDb,
  untilSomeoneWaitsOnALock,
} from "./helpers.js";

const db = setupTestDb();

type Headers = Record<string, string>;
let signupTally = new SignupTally(memoryLogger());
beforeEach(() => {
  signupTally = new SignupTally(memoryLogger());
});
const app = () => makeApp(db, { signupTally });
const me = async (cookie: Headers) =>
  meResponseSchema.parse(await (await app().request("/v1/me", { headers: cookie })).json());
const settings = (cookie: Headers, body: unknown) =>
  app().request("/v1/me/settings", { ...json(body, cookie), method: "PATCH" });
const welcome = (cookie: Headers, body: unknown = {}) =>
  app().request("/v1/me/welcome", json(body, cookie));
const tally = () => db.select().from(signupSources);

describe("display names (ADR 0032)", () => {
  it("starts with none, and GitHub's name stays apart", async () => {
    const ada = await createUserWithSession(db, "ada");
    await db.update(users).set({ name: "Ada L." }).where(eq(users.id, ada.user.id));

    expect(await me(ada.cookie)).toMatchObject({ name: "Ada L.", displayName: null });
  });

  it("saves one through settings, tidied, and clears it with null", async () => {
    const ada = await createUserWithSession(db, "ada");

    const saved = await settings(ada.cookie, { displayName: "  Ada   Lovelace " });
    expect(saved.status).toBe(200);
    expect((await me(ada.cookie)).displayName).toBe("Ada Lovelace");

    await settings(ada.cookie, { displayName: null });
    expect((await me(ada.cookie)).displayName).toBeNull();
  });

  it("refuses a name that breaks the rules, saving nothing", async () => {
    const ada = await createUserWithSession(db, "ada");

    for (const displayName of ["https://example.com", "a".repeat(41), "Ada\u202E", "Ada 🔥"]) {
      const res = await settings(ada.cookie, { displayName });
      expect(res.status).toBe(400);
    }
    expect((await me(ada.cookie)).displayName).toBeNull();
  });

  it("isn't changed by signing in again", async () => {
    const ada = await createUserWithSession(db, "ada");
    await settings(ada.cookie, { displayName: "Ada" });

    await upsertGithubUser(db, {
      githubId: ada.user.githubId,
      username: "ada",
      name: "Ada from GitHub",
      avatarUrl: null,
    });

    expect(await me(ada.cookie)).toMatchObject({ name: "Ada from GitHub", displayName: "Ada" });
  });

  it("goes in your data export, with when you saw the welcome step", async () => {
    const ada = await createUserWithSession(db, "ada");
    await settings(ada.cookie, { displayName: "Ada" });
    await welcome(ada.cookie, { heardFrom: "hacker_news" });

    const res = await app().request("/v1/me/export", { headers: ada.cookie });
    const text = await res.text();
    const { user } = accountExportSchema.parse(JSON.parse(text));

    expect([user.displayName, user.welcomedAt]).toEqual(["Ada", NOW.toISOString()]);
    expect(text).not.toContain("hacker_news");
  });
});

describe("POST /v1/me/welcome (ADR 0032)", () => {
  it("marks the step done, whether you answered or skipped", async () => {
    const ada = await createUserWithSession(db, "ada");
    expect((await me(ada.cookie)).welcomed).toBe(false);

    const res = await welcome(ada.cookie);

    expect(res.status).toBe(204);
    expect((await me(ada.cookie)).welcomed).toBe(true);
    expect(signupTally.size).toBe(0);
  });

  it("takes where you heard once per account", async () => {
    const ada = await createUserWithSession(db, "ada");
    const linus = await createUserWithSession(db, "linus");

    await welcome(ada.cookie, { heardFrom: "github" });
    await welcome(linus.cookie, { heardFrom: "github" });
    await welcome(ada.cookie, { heardFrom: "github" });

    expect(signupTally.size).toBe(2);
  });

  it("writes nothing until five answers wait, then the batch in one statement, with no user id", async () => {
    const sources = ["github", "reddit", "github", "github", "reddit"] as const;
    const people = [];
    for (const [i] of sources.entries()) people.push(await createUserWithSession(db, `p${i}`));

    for (const [i, heardFrom] of sources.entries()) {
      if (i === SIGNUP_TALLY_BATCH - 1) expect(await tally()).toEqual([]);
      await welcome(people[i]?.cookie ?? {}, { heardFrom });
    }

    expect(await tally()).toEqual([
      { month: "2026-11-01", source: "github", count: 3 },
      { month: "2026-11-01", source: "reddit", count: 2 },
    ]);
    // One statement, one transaction id: the database shows a batch, never one answer.
    const xmins = await db.execute<{ xmin: string }>(sql`select xmin::text from signup_sources`);
    expect(new Set([...xmins].map((r) => r.xmin)).size).toBe(1);
    expect(signupTally.size).toBe(0);
  });

  it("counts an account up to the millisecond before it's a day old, and not after", async () => {
    const ada = await createUserWithSession(db, "ada");
    const linus = await createUserWithSession(db, "linus");
    const at = (ms: number) => new Date(NOW.getTime() - ms);
    await db
      .update(users)
      .set({ createdAt: at(HEARD_FROM_WINDOW_MS - 1) })
      .where(eq(users.id, ada.user.id));
    await db
      .update(users)
      .set({ createdAt: at(HEARD_FROM_WINDOW_MS) })
      .where(eq(users.id, linus.user.id));

    await welcome(ada.cookie, { heardFrom: "reddit" });
    await welcome(linus.cookie, { heardFrom: "reddit" });

    expect(signupTally.size).toBe(1);
  });

  it("doesn't count an existing account seeing the step for the first time", async () => {
    const ada = await createUserWithSession(db, "ada");
    await db
      .update(users)
      .set({ createdAt: new Date("2026-10-01T00:00:00.000Z") })
      .where(eq(users.id, ada.user.id));

    expect((await welcome(ada.cookie, { heardFrom: "reddit" })).status).toBe(204);

    expect(signupTally.size).toBe(0);
    expect((await me(ada.cookie)).welcomed).toBe(true);
  });

  it("counts once when two tabs finish the step at the same moment", async () => {
    const ada = await createUserWithSession(db, "ada");
    const other = createDb(process.env.TEST_DATABASE_URL as string);
    let release = () => {};
    const gate = new Promise<void>((r) => {
      release = r;
    });
    let locked = false;
    // Holds ada's row, so both tabs' requests queue behind it and run as close together as can be.
    const holding = other.db.transaction(async (tx) => {
      await tx.select().from(users).where(eq(users.id, ada.user.id)).for("update");
      locked = true;
      await gate;
    });
    while (!locked) await new Promise((r) => setImmediate(r));

    const tabs = [welcome(ada.cookie, { heardFrom: "x" }), welcome(ada.cookie, { heardFrom: "x" })];
    try {
      await untilSomeoneWaitsOnALock(db, 2);
    } finally {
      release();
      await holding;
      await other.close();
    }

    expect((await Promise.all(tabs)).map((r) => r.status)).toEqual([204, 204]);
    expect(signupTally.size).toBe(1);
  });

  it("refuses a source that isn't a preset", async () => {
    const ada = await createUserWithSession(db, "ada");

    const res = await welcome(ada.cookie, { heardFrom: "my friend bob" });

    expect(res.status).toBe(400);
    expect((await me(ada.cookie)).welcomed).toBe(false);
  });

  it("needs a browser session: 401 with none, and to an API key", async () => {
    const { auth } = await createUserWithKey(db, "ada");

    expect((await welcome({})).status).toBe(401);
    expect((await welcome(auth)).status).toBe(401);
  });

  it("keeps the tally when an account is deleted", async () => {
    const people = [];
    for (let i = 0; i < SIGNUP_TALLY_BATCH; i++)
      people.push(await createUserWithSession(db, `p${i}`));
    for (const p of people) await welcome(p.cookie, { heardFrom: "youtube" });

    await app().request("/v1/me", {
      ...json({ confirm: "p0" }, people[0]?.cookie),
      method: "DELETE",
    });

    expect(await tally()).toEqual([{ month: "2026-11-01", source: "youtube", count: 5 }]);
  });
});
