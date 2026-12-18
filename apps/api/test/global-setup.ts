import { runMigrations } from "../src/db/migrate.js";
import { testDatabaseUrl } from "./database-url.js";

export default async function setup() {
  const url = testDatabaseUrl();
  if (!/test/.test(url)) {
    throw new Error(`Refusing to run tests against "${url}": database name must contain "test"`);
  }
  await runMigrations(url);
}
