/**
 * Starts an agent's development account over (docs/development.md → Agent logins): deletes it and
 * what it changed, creates it again with a week of sample coding, and writes a new login to
 * `.<name>-session` in the repository root.
 *   pnpm --filter @forkyou/api db:reset-agent agent-critic
 */
import { createDb } from "../src/db/client.js";
import { loadEnv } from "../src/env.js";
import { AGENT_ACCOUNTS, isAgentName, resetAgentAccount } from "../src/services/agent-accounts.js";
import { writeAgentSessionFile } from "./agent-session-file.js";

const name = process.argv[2] ?? "";
if (!isAgentName(name)) {
  console.error(`Usage: db:reset-agent <${Object.keys(AGENT_ACCOUNTS).join("|")}>`);
  process.exit(1);
}
const env = loadEnv();
if (env.NODE_ENV === "production") throw new Error("Refusing to reset an account in production");

const { db, close } = createDb(env.DATABASE_URL);
const { token } = await resetAgentAccount(db, name);
console.log(`Reset ${name}. Its login is in ${writeAgentSessionFile(name, token)}.`);
await close();
