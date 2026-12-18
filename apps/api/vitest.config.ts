import { defineConfig } from "vitest/config";
import { testDatabaseUrl } from "./test/database-url.js";

export default defineConfig({
  test: {
    globalSetup: ["./test/global-setup.ts"],
    // Test files share one database and truncate it between tests.
    fileParallelism: false,
    env: { TEST_DATABASE_URL: testDatabaseUrl() },
  },
});
