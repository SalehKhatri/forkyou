import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  // Component tests (*.test.tsx) opt into a DOM with `// @vitest-environment jsdom`.
  test: { include: ["src/**/*.test.{ts,tsx}"] },
});
