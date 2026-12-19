import { chmodSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import type { AgentName } from "../src/services/agent-accounts.js";

/**
 * Writes an agent's login to `.<name>-session` in the repository root (gitignored, readable only by
 * you), where the verify-ui sweep and the agents read it. Returns the file's path. The token itself
 * is never printed.
 */
export function writeAgentSessionFile(name: AgentName, token: string): string {
  const path = fileURLToPath(new URL(`../../../.${name}-session`, import.meta.url));
  writeFileSync(path, token, { mode: 0o600 });
  chmodSync(path, 0o600);
  return path;
}
