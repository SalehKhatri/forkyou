import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const DEFAULT = "postgres://localhost:5432/forkyou_v2_test";

/**
 * The database the API tests use: `TEST_DATABASE_URL` if it's set; otherwise the worktree's own,
 * named in the `.test-database-url` that `scripts/worktree.mjs` writes at its root, so branches
 * tested at the same time never empty each other's tables; otherwise `forkyou_v2_test`. Shared by
 * the Vitest config (for the tests) and the global setup (for the migrations), so both always
 * agree.
 */
export function testDatabaseUrl(): string {
  if (process.env.TEST_DATABASE_URL) return process.env.TEST_DATABASE_URL;
  const file = fileURLToPath(new URL("../../../.test-database-url", import.meta.url));
  if (existsSync(file)) return readFileSync(file, "utf8").trim();
  return DEFAULT;
}
