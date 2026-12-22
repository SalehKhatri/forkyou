import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const DEFAULT = "postgres://localhost:5432/forkyou_v2_test";

/**
 * `TEST_DATABASE_URL`, else the worktree's own from `.test-database-url` (so parallel branches
 * never empty each other's tables), else `forkyou_v2_test`. Vitest and the global setup share it.
 */
export function testDatabaseUrl(): string {
  if (process.env.TEST_DATABASE_URL) return process.env.TEST_DATABASE_URL;
  const file = fileURLToPath(new URL("../../../.test-database-url", import.meta.url));
  if (existsSync(file)) return readFileSync(file, "utf8").trim();
  return DEFAULT;
}
