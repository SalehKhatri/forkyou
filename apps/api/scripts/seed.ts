/**
 * Local demo data, so the app is usable without GitHub OAuth.
 *   pnpm --filter @forkyou/api db:seed
 * Adds the demo users (it deletes nothing of theirs) and prints an API key and a session cookie for
 * `demo`. Also starts the agents' own accounts over and writes their logins to `.<name>-session`
 * in the repository root (docs/development.md → Agent logins).
 */
import { createDb } from "../src/db/client.js";
import { loadEnv } from "../src/env.js";
import {
  AGENT_ACCOUNTS,
  resetAgentAccount,
  sampleSessions,
} from "../src/services/agent-accounts.js";
import { createApiKey, createAuthSession, upsertGithubUser } from "../src/services/auth.js";
import { ingestSessions } from "../src/services/ingest.js";
import { recordPresence } from "../src/services/presence.js";
import { writeAgentSessionFile } from "./agent-session-file.js";

const env = loadEnv();
if (env.NODE_ENV === "production") throw new Error("Refusing to seed a production database");

const { db, close } = createDb(env.DATABASE_URL);
const now = new Date();

const people = [
  { githubId: 9_000_001, username: "demo", name: "Demo User" },
  { githubId: 9_000_002, username: "ada", name: null },
  { githubId: 9_000_003, username: "linus", name: null },
  { githubId: 9_000_004, username: "grace", name: null },
];

let demoKey = "";
let demoToken = "";
for (const [i, p] of people.entries()) {
  const user = await upsertGithubUser(db, { ...p, avatarUrl: null });
  await ingestSessions(db, user.id, sampleSessions(i, now), now);
  if (i < 2) await recordPresence(db, user.id, { online: true, language: "typescript" });
  if (i === 0) {
    demoKey = (await createApiKey(db, user.id, "seed")).key;
    demoToken = (await createAuthSession(db, user.id)).token;
  }
}

const agentFiles: string[] = [];
for (const name of Object.keys(AGENT_ACCOUNTS) as (keyof typeof AGENT_ACCOUNTS)[]) {
  const { token } = await resetAgentAccount(db, name, now);
  agentFiles.push(writeAgentSessionFile(name, token));
}

console.log(`Seeded ${people.length} users and ${agentFiles.length} agent accounts.

API key (Authorization: Bearer …):
  ${demoKey}

Browser login: open http://localhost:3000, then in DevTools → Application → Cookies set
  fy_session = ${demoToken}

Agent logins (never printed): ${agentFiles.join(", ")}
`);
await close();
