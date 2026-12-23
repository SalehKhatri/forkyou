import { chmodSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { repoRoot } from "../../../scripts/repo-root.mjs";
import type { AgentName } from "../src/services/agent-accounts.js";

/**
 * Writes the login to `.<name>-session` in the repository root (gitignored, readable only by you),
 * where the verify-ui sweep and the agents read it. The token itself is never printed.
 */
export function writeAgentSessionFile(name: AgentName, token: string): string {
  const path = join(repoRoot(), `.${name}-session`);
  writeFileSync(path, token, { mode: 0o600 });
  chmodSync(path, 0o600);
  return path;
}
