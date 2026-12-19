import { sql } from "drizzle-orm";
import type { Db } from "../db/client.js";
import { userBadges } from "../db/schema.js";
import type { TtlCache } from "../lib/cache.js";
import type { Logger } from "../lib/log.js";
import { days } from "../lib/time.js";
import { tiersReached } from "./badge-rules.js";
import type { EarnedTier } from "./badges.js";

/** Finished weeks a user ended in the top 10, the top 3 and at #1. */
export type RankWeeks = { top10: number; podium: number; champion: number };

/** Every ranked user's weeks, by user id, and the week they were counted up to. */
export type RankStandings = { before: string; weeks: Record<string, RankWeeks> };

/** The Monday (YYYY-MM-DD) that starts the UTC calendar week containing `now`. */
export function weekStart(now: Date): string {
  const day = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  day.setUTCDate(day.getUTCDate() - ((day.getUTCDay() + 6) % 7));
  return day.toISOString().slice(0, 10);
}

/**
 * Ranks every finished UTC calendar week, Monday to Sunday, from the `daily_stats` rollup, and
 * awards the rank badges (ADR 0014): Top 10's tiers by the number of weeks in the top 10, Podium
 * for a week in the top 3, Champion for a week at #1.
 *
 * Guarantees:
 * - Ranked like the leaderboard: most time first, ties by username, hidden accounts (ADR 0007)
 *   left out before ranking, so they take no place and earn nothing.
 * - Idempotent: every week is recomputed and tiers are inserted if missing, so no snapshot table
 *   is needed (ADR 0006), and running it again, or on several API instances, changes nothing.
 *
 * Returns the standings, which also give each user's progress, and the tiers newly earned.
 */
export async function awardRankBadges(
  db: Db,
  now: Date,
): Promise<{ standings: RankStandings; earned: number }> {
  const before = weekStart(now);
  const rows = await db.execute<{ user_id: string } & RankWeeks>(sql`
    with weekly as (
      select ds.user_id, date_trunc('week', ds.day) as week, sum(ds.seconds) as total
      from daily_stats ds
      join users u on u.id = ds.user_id and u.leaderboard_hidden_at is null
      where ds.day < ${before}::date
      group by 1, 2
    ),
    ranked as (
      select w.user_id,
             row_number() over (partition by w.week order by w.total desc, u.username) as place
      from weekly w join users u on u.id = w.user_id
    )
    select user_id,
           count(*) filter (where place <= 10)::int as top10,
           count(*) filter (where place <= 3)::int as podium,
           count(*) filter (where place = 1)::int as champion
    from ranked where place <= 10
    group by user_id`);

  const weeks: Record<string, RankWeeks> = {};
  const tiers: (EarnedTier & { userId: string })[] = [];
  for (const { user_id: userId, top10, podium, champion } of rows) {
    weeks[userId] = { top10, podium, champion };
    const reached = tiersReached("top-10", top10);
    for (let tier = 1; tier <= reached; tier++) tiers.push({ userId, badge: "top-10", tier });
    if (podium > 0) tiers.push({ userId, badge: "podium", tier: 1 });
    if (champion > 0) tiers.push({ userId, badge: "champion", tier: 1 });
  }

  let earned = 0;
  // Well under Postgres's limit of 65,535 parameters per statement (four per row).
  for (let i = 0; i < tiers.length; i += 5000) {
    const inserted = await db
      .insert(userBadges)
      .values(tiers.slice(i, i + 5000).map((t) => ({ ...t, earnedAt: now })))
      .onConflictDoNothing()
      .returning({ badge: userBadges.badge });
    earned += inserted.length;
  }
  return { standings: { before, weeks }, earned };
}

/**
 * How the standings are cached: refreshed in the background once they're an hour old, and the
 * old ones served meanwhile for up to a week, so no request waits for the ranking (about 3 s at
 * 10,000 users, measured in #108, docs/performance.md).
 */
export const RANK_CACHE = { ttlMs: 60 * 60_000, maxStaleMs: days(8) };

/**
 * The latest standings. Each refresh ranks every finished week and awards the rank badges, so a
 * week's badges arrive within an hour of Monday 00:00 UTC (the API also refreshes hourly).
 */
export function getRankStandings(
  cache: TtlCache<RankStandings>,
  db: Db,
  log: Logger,
  now: Date,
): Promise<RankStandings> {
  return cache.getOrSet("standings", async () => {
    const { standings, earned } = await awardRankBadges(db, now);
    if (earned > 0) log.info("rank badges awarded", { before: standings.before, earned });
    return standings;
  });
}
