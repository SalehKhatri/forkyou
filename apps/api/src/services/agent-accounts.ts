import { randomUUID } from "node:crypto";
import type { Session } from "@forkyou/shared";
import { eq } from "drizzle-orm";
import type { Db } from "../db/client.js";
import { type User, users } from "../db/schema.js";
import { deleteAccount } from "./account.js";
import { createAuthSession, upsertGithubUser } from "./auth.js";
import { ingestSessions } from "./ingest.js";

/**
 * One made-up account per agent on a development database, so an agent never acts as a person.
 * The GitHub ids are beyond what GitHub hands out this decade and apart from the seed's demo users.
 * `agent-staff` lets the design critic check /admin while `agent-critic` sees what a user sees.
 */
export const AGENT_ACCOUNTS = {
  "agent-main": { githubId: 9_100_001, staffRole: null },
  "agent-critic": { githubId: 9_100_002, staffRole: null },
  "agent-staff": { githubId: 9_100_003, staffRole: "admin" },
} as const satisfies Record<string, Pick<User, "githubId" | "staffRole">>;

export type AgentName = keyof typeof AGENT_ACCOUNTS;

export const isAgentName = (name: string): name is AgentName => Object.hasOwn(AGENT_ACCOUNTS, name);

const LANGUAGES = ["typescript", "rust", "python", "go", "typescriptreact"];
const PROJECTS = ["forkyou", "dotfiles", "api"];

/**
 * Six days of short coding sessions ending just before `now`, for demo data. `variant` (0 to 3)
 * shifts the languages and makes each person code a different amount, so a board isn't a tie.
 */
export function sampleSessions(variant: number, now: Date): Session[] {
  const sessions: Session[] = [];
  for (let day = 0; day < 6; day++) {
    for (let s = 0; s < 4 - variant; s++) {
      const minutes = 5 + ((day * 7 + s * 3 + variant) % 10);
      const endsAgo = day * 1440 + s * 20 + 5;
      sessions.push({
        id: randomUUID(),
        startedAt: new Date(now.getTime() - (endsAgo + minutes) * 60_000).toISOString(),
        durationSeconds: minutes * 60,
        language: LANGUAGES[(day + s + variant) % LANGUAGES.length] ?? "typescript",
        project: PROJECTS[s % PROJECTS.length],
        editor: "vscode",
        linesAdded: 10,
        linesRemoved: 2,
      });
    }
  }
  return sessions;
}

/**
 * Everything the agent changed goes with its old account; the new one has a week of sample coding.
 * The old session token stops working.
 */
export async function resetAgentAccount(
  db: Db,
  name: AgentName,
  now: Date = new Date(),
): Promise<{ token: string }> {
  const { githubId, staffRole } = AGENT_ACCOUNTS[name];
  const [existing] = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.githubId, githubId));
  if (existing) await deleteAccount(db, existing.id);
  const user = await upsertGithubUser(db, {
    githubId,
    username: name,
    name: null,
    avatarUrl: null,
  });
  if (staffRole) await db.update(users).set({ staffRole }).where(eq(users.id, user.id));
  await ingestSessions(db, user.id, sampleSessions(0, now), now);
  const { token } = await createAuthSession(db, user.id, now);
  return { token };
}
