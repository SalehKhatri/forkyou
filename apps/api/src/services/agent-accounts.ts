import { randomUUID } from "node:crypto";
import type { Session } from "@forkyou/shared";
import { eq } from "drizzle-orm";
import type { Db } from "../db/client.js";
import { users } from "../db/schema.js";
import { deleteAccount } from "./account.js";
import { createAuthSession, upsertGithubUser } from "./auth.js";
import { ingestSessions } from "./ingest.js";

/**
 * Made-up accounts that agents sign in as on a development database, one each, so an agent never
 * acts as a person (docs/development.md → Agent logins). The GitHub ids are outside the range
 * GitHub hands out to real accounts this decade and apart from the seed's demo users.
 */
export const AGENT_ACCOUNTS = {
  "agent-main": 9_100_001,
  "agent-critic": 9_100_002,
} as const;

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
 * Deletes the agent's account if it exists (everything it changed goes with it, through
 * `deleteAccount`) and creates it again with a week of sample coding and a new login session.
 * Returns the session token; the old one stops working. Touches no other account.
 */
export async function resetAgentAccount(
  db: Db,
  name: AgentName,
  now: Date = new Date(),
): Promise<{ token: string }> {
  const githubId = AGENT_ACCOUNTS[name];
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
  await ingestSessions(db, user.id, sampleSessions(0, now), now);
  const { token } = await createAuthSession(db, user.id, now);
  return { token };
}
