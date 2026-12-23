const DEFAULT = "postgres://localhost:5432/forkyou_v2_test";

/** `TEST_DATABASE_URL`, else `forkyou_v2_test`. Vitest and the global setup share it. */
export function testDatabaseUrl(): string {
  return process.env.TEST_DATABASE_URL || DEFAULT;
}
