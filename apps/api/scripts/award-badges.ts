/**
 * Awards everyone the badges their history has already earned (ADR 0014), except the rank badges,
 * which the API awards itself every hour (`awardRankBadges`).
 *   pnpm --filter @forkyou/api db:award-badges
 * Run it once when badges launch. Safe to run again, and while the API is running: it only adds
 * tiers that aren't stored yet.
 */
import { asc } from "drizzle-orm";
import { createDb } from "../src/db/client.js";
import { users } from "../src/db/schema.js";
import { loadEnv } from "../src/env.js";
import { awardAllBadges } from "../src/services/badges.js";

const env = loadEnv();
const { db, close } = createDb(env.DATABASE_URL);
const started = Date.now();
const everyone = await db.select({ id: users.id }).from(users).orderBy(asc(users.createdAt));
let tiers = 0;
for (const { id } of everyone) tiers += (await awardAllBadges(db, id, new Date())).length;
console.log(
  `badges awarded: ${tiers} tiers to ${everyone.length} users in ${Date.now() - started} ms`,
);
await close();
