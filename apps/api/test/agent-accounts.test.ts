import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { codingSessions, users } from "../src/db/schema.js";
import { AGENT_ACCOUNTS, resetAgentAccount } from "../src/services/agent-accounts.js";
import { validateAuthSession } from "../src/services/auth.js";
import { NOW, setupTestDb } from "./helpers.js";

const db = setupTestDb();

const sessionCount = async (userId: string) =>
  (await db.select().from(codingSessions).where(eq(codingSessions.userId, userId))).length;

describe("resetAgentAccount", () => {
  it("creates the agent's account with a week of coding and a working login", async () => {
    const { token } = await resetAgentAccount(db, "agent-critic", NOW);

    const login = await validateAuthSession(db, token, NOW);
    expect(login?.user.username).toBe("agent-critic");
    expect(login?.user.githubId).toBe(AGENT_ACCOUNTS["agent-critic"].githubId);
    expect(await sessionCount(login?.user.id ?? "")).toBeGreaterThan(0);
  });

  it("starts the account over: what the agent changed is gone and its old login stops working", async () => {
    const first = await resetAgentAccount(db, "agent-main", NOW);
    await db.update(users).set({ rowStyle: "ember" }).where(eq(users.username, "agent-main"));

    const second = await resetAgentAccount(db, "agent-main", NOW);

    const [account] = await db.select().from(users).where(eq(users.username, "agent-main"));
    expect(account?.rowStyle).toBe("plain");
    expect(await validateAuthSession(db, first.token, NOW)).toBeNull();
    expect((await validateAuthSession(db, second.token, NOW))?.user.id).toBe(account?.id);
  });

  it("makes only agent-staff staff, and a reset keeps its role", async () => {
    await resetAgentAccount(db, "agent-critic", NOW);
    await resetAgentAccount(db, "agent-staff", NOW);
    await resetAgentAccount(db, "agent-staff", NOW);

    const roles = Object.fromEntries(
      (await db.select({ username: users.username, staffRole: users.staffRole }).from(users)).map(
        (u) => [u.username, u.staffRole],
      ),
    );
    expect(roles).toEqual({ "agent-critic": null, "agent-staff": "admin" });
  });

  it("leaves other accounts alone", async () => {
    await resetAgentAccount(db, "agent-main", NOW);

    await resetAgentAccount(db, "agent-critic", NOW);

    const names = (await db.select({ username: users.username }).from(users)).map(
      (u) => u.username,
    );
    expect(names.sort()).toEqual(["agent-critic", "agent-main"]);
  });
});
