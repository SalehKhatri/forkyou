import {
  type BadgeId,
  isBadgeId,
  LEADERBOARD_SIZE,
  type LeaderboardRange,
  type LeaderboardResponse,
} from "@forkyou/shared";
import { sql } from "drizzle-orm";
import type { Db } from "../db/client.js";
import { days } from "../lib/time.js";
import { isOnline } from "./presence.js";
import { publicRow } from "./row.js";

/** Rolling windows, so the board never "resets" to empty at midnight UTC. */
const RANGE_DAYS: Record<LeaderboardRange, number> = { day: 1, week: 7, month: 30 };

type Row = {
  id: string;
  username: string;
  avatar_url: string | null;
  total: number;
  top_language: string | null;
  show_presence: boolean;
  last_seen_at: string | Date | null;
  offline_at: string | Date | null;
  row_style: string;
  title: string | null;
  pinned_badges: string[];
  show_moment_badges: boolean;
};

const toDate = (v: string | Date | null) => (v === null ? null : new Date(v));

export async function getLeaderboard(
  db: Db,
  range: LeaderboardRange,
  now: Date = new Date(),
): Promise<LeaderboardResponse> {
  const since = new Date(now.getTime() - days(RANGE_DAYS[range])).toISOString();

  // Whole UTC days come from the daily_stats rollup; only the partial day the window starts in
  // is read from raw sessions. Same totals as summing every session since `since`, but the work
  // grows with users × days instead of with sessions (ADR 0006, docs/performance.md).
  const rows = await db.execute<Row>(sql`
    with bounds as (
      select ${since}::timestamptz as since,
             (${since}::timestamptz at time zone 'UTC')::date as first_day
    ),
    windowed as (
      select ds.user_id, ds.language, ds.seconds::bigint as seconds
      from daily_stats ds, bounds b
      where ds.day > b.first_day
      union all
      select cs.user_id, cs.language, cs.duration_seconds::bigint
      from coding_sessions cs, bounds b
      where cs.started_at >= b.since
        and cs.started_at < (b.first_day + 1)::timestamp at time zone 'UTC'
    ),
    per_language as (
      select user_id, language, sum(seconds) as s from windowed group by 1, 2
    ),
    totals as (
      -- Hidden accounts (ADR 0007) are dropped before the limit, so they can't take a slot.
      select pl.user_id, sum(pl.s)::int as total
      from per_language pl
      join users u on u.id = pl.user_id and u.leaderboard_hidden_at is null
      group by pl.user_id
      order by total desc
      limit ${LEADERBOARD_SIZE}
    ),
    langs as (
      select distinct on (pl.user_id) pl.user_id, pl.language
      from per_language pl
      join totals t on t.user_id = pl.user_id
      order by pl.user_id, pl.s desc, pl.language
    )
    select u.id, u.username, u.avatar_url, t.total, l.language as top_language,
           u.show_presence, u.last_seen_at, u.offline_at,
           u.row_style, u.title, u.pinned_badges, u.show_moment_badges
    from totals t
    join users u on u.id = t.user_id
    left join langs l on l.user_id = t.user_id
    order by t.total desc, u.username asc`);

  const tiers = await bestTiers(
    db,
    rows.map((r) => r.id),
  );
  return {
    range,
    entries: rows.map((r, i) => ({
      rank: i + 1,
      username: r.username,
      avatarUrl: r.avatar_url,
      totalSeconds: r.total,
      topLanguage: r.top_language,
      online: isOnline(
        {
          showPresence: r.show_presence,
          lastSeenAt: toDate(r.last_seen_at),
          offlineAt: toDate(r.offline_at),
        },
        now,
      ),
      ...publicRow(
        { rowStyle: r.row_style, title: r.title, pinnedBadges: r.pinned_badges },
        r.show_moment_badges,
        tiers.get(r.id) ?? new Map(),
      ),
    })),
  };
}

/** Each user's best tier of every badge they've earned, for the pins on their rows. */
async function bestTiers(db: Db, userIds: string[]): Promise<Map<string, Map<BadgeId, number>>> {
  const byUser = new Map<string, Map<BadgeId, number>>();
  if (userIds.length === 0) return byUser;
  const rows = await db.execute<{ user_id: string; badge: string; tier: number }>(sql`
    select user_id, badge, max(tier)::int as tier from user_badges
    where user_id in (${sql.join(
      userIds.map((id) => sql`${id}::uuid`),
      sql`, `,
    )})
    group by 1, 2`);
  for (const r of rows) {
    if (!isBadgeId(r.badge)) continue;
    const mine = byUser.get(r.user_id) ?? new Map<BadgeId, number>();
    mine.set(r.badge, r.tier);
    byUser.set(r.user_id, mine);
  }
  return byUser;
}
