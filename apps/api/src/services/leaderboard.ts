import {
  type BadgeId,
  type FriendsBoardResponse,
  isBadgeId,
  LEADERBOARD_SIZE,
  type LeaderboardRange,
  type LeaderboardResponse,
  publicRow,
  RANK_CHANGE_HOURS,
} from "@forkyou/shared";
import { type SQL, sql } from "drizzle-orm";
import type { Db } from "../db/client.js";
import { days } from "../lib/time.js";
import { isOnline } from "./presence.js";
import { utcDay } from "./rollups.js";

/**
 * The public and friends leaderboards (ADR 0023). Totals are exact, read mostly from daily_stats so
 * the work grows with users × days, not sessions (#19); that relies on daily_stats equalling the
 * sum of its sessions (if it drifts, run `db:rebuild-rollups`). Accounts hidden by staff are left
 * out before the top-100 cut, except a friends board's owner. Nobody with no time in the window
 * is on a board, the owner included.
 */

/** Rolling windows, so the board never "resets" to empty at midnight UTC. */
const RANGE_DAYS: Record<LeaderboardRange, number> = { day: 1, week: 7, month: 30 };

type Row = {
  id: string;
  username: string;
  display_name: string | null;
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
  leaderboard_hidden_at: string | Date | null;
  previous_rank: number | null;
};

const toDate = (v: string | Date | null) => (v === null ? null : new Date(v));

const HALF_DAY = 12 * 3_600_000;
const utcMidnight = (t: Date) =>
  new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth(), t.getUTCDate()));

/** Raw sessions that started in [from, to), added (1) or taken away (-1). */
type RawPart = { from: Date; to: Date; sign: 1 | -1 };

/*
 * A window's partial first and last days are read from raw sessions, on whichever side of the cut
 * is shorter: the part inside the window, or the day's daily_stats total minus the part outside
 * it. Both give the same answer, and a raw read is never more than half a day. Windows are at
 * least a day long, so their first and last days are never the same day.
 */

function splitWindowStart(since: Date): { fromDay: Date; raw: RawPart } {
  const start = utcMidnight(since);
  const end = new Date(start.getTime() + days(1));
  return since.getTime() - start.getTime() <= HALF_DAY
    ? { fromDay: start, raw: { from: start, to: since, sign: -1 } } // whole day, minus before
    : { fromDay: end, raw: { from: since, to: end, sign: 1 } }; // only what came after
}

function splitWindowEnd(until: Date): { toDay: Date; raw: RawPart } {
  const start = utcMidnight(until);
  const end = new Date(start.getTime() + days(1));
  return until.getTime() - start.getTime() <= HALF_DAY
    ? { toDay: start, raw: { from: start, to: until, sign: 1 } } // only what came before
    : { toDay: end, raw: { from: until, to: end, sign: -1 } }; // whole day, minus after
}

/**
 * Rows of (user_id, language, now, earlier) whose sums are exactly each user's seconds in the
 * live window (since `liveSince`, with no end) and in the earlier one ([since, until)). The two
 * windows overlap almost entirely, so daily_stats is scanned once for both, and each row counts
 * towards whichever windows its day is in. With `members`, only those users' rows are read, so a
 * friends board scans a handful of users rather than everyone.
 */
function windowRows(
  liveSince: Date,
  earlier: { since: Date; until: Date },
  members?: readonly string[],
): SQL {
  // An array literal ('{…}', ids from our own database), because Drizzle spreads a JS array into
  // a list of parameters, which hits Postgres's cap and changes the SQL with every friend count.
  // The cast checks every element is a uuid.
  const ids = members ? `{${members.join(",")}}` : null;
  const only = (column: SQL) => (ids ? sql` and ${column} = any(${ids}::uuid[])` : sql``);
  const live = splitWindowStart(liveSince);
  const from = splitWindowStart(earlier.since);
  const to = splitWindowEnd(earlier.until);
  const first = new Date(Math.min(live.fromDay.getTime(), from.fromDay.getTime()));
  // Grouped here, before the raw rows join it: grouped together with them, Postgres sorts every
  // daily_stats row instead of hashing them, and the sort spills to disk. Summing the int column
  // (not a bigint cast) keeps the sums in fast 64-bit integers.
  const stats = sql`
    select ds.user_id, ds.language,
           sum(case when ds.day >= ${utcDay(live.fromDay)}::date
                    then ds.seconds else 0 end) as now,
           sum(case when ds.day >= ${utcDay(from.fromDay)}::date
                     and ds.day < ${utcDay(to.toDay)}::date
                    then ds.seconds else 0 end) as earlier
    from daily_stats ds
    where ds.day >= ${utcDay(first)}::date${only(sql`ds.user_id`)}
    group by 1, 2`;
  const raw = ({ from, to, sign }: RawPart, column: "now" | "earlier") => {
    const seconds = sql`${sign}::bigint * cs.duration_seconds`;
    return sql`
      select cs.user_id, cs.language,
             ${column === "now" ? seconds : sql`0::bigint`} as now,
             ${column === "earlier" ? seconds : sql`0::bigint`} as earlier
      from coding_sessions cs
      where cs.started_at >= ${from.toISOString()}::timestamptz
        and cs.started_at < ${to.toISOString()}::timestamptz${only(sql`cs.user_id`)}`;
  };
  return sql.join(
    [stats, raw(live.raw, "now"), raw(from.raw, "earlier"), raw(to.raw, "earlier")],
    sql` union all `,
  );
}

type Members = { ids: readonly string[]; me: string };

async function rankedRows(
  db: Db,
  range: LeaderboardRange,
  now: Date,
  members: Members | null,
): Promise<Row[]> {
  const liveSince = new Date(now.getTime() - days(RANGE_DAYS[range]));
  // The same board at its comparison point, for each entry's previousRank.
  const then = new Date(now.getTime() - RANK_CHANGE_HOURS[range] * 3_600_000);
  const earlier = { since: new Date(then.getTime() - days(RANGE_DAYS[range])), until: then };
  const visible = members
    ? sql`(u.leaderboard_hidden_at is null or u.id = ${members.me}::uuid)`
    : sql`u.leaderboard_hidden_at is null`;
  // A friends board has no top-100 cut: there's no cap on friends.
  const limit = members ? sql`` : sql`limit ${LEADERBOARD_SIZE}`;

  return db.execute<Row>(sql`
    with windowed as (${windowRows(liveSince, earlier, members?.ids)}),
    per_language as (
      select user_id, language, sum(now) as s, sum(earlier) as earlier
      from windowed group by 1, 2
    ),
    totals as (
      -- Rows can net to 0 for a language with no time in the window (see windowRows), so it's left
      -- out.
      select pl.user_id, sum(pl.s)::int as total
      from per_language pl
      join users u on u.id = pl.user_id and ${visible}
      where pl.s > 0
      group by pl.user_id, u.username
      -- The username breaks ties before the cut too, so the last place never depends on chance.
      order by total desc, u.username asc
      ${limit}
    ),
    langs as (
      select distinct on (pl.user_id) pl.user_id, pl.language
      from per_language pl
      join totals t on t.user_id = pl.user_id
      where pl.s > 0
      order by pl.user_id, pl.s desc, pl.language
    ),
    earlier_ranks as (${
      members
        ? // No movement on a friends board yet, so the earlier window isn't ranked.
          sql`select null::uuid as user_id, null::int as rank where false`
        : sql`
      -- Everyone visible, not just the top 100, so a climber from off the board gets a number.
      select pl.user_id,
             row_number() over (order by sum(pl.earlier) desc, u.username asc)::int as rank
      from per_language pl
      join users u on u.id = pl.user_id and ${visible}
      group by pl.user_id, u.username
      having sum(pl.earlier) > 0`
    })
    select u.id, u.username, u.display_name, u.avatar_url, t.total, l.language as top_language,
           u.show_presence, u.last_seen_at, u.offline_at,
           u.row_style, u.title, u.pinned_badges, u.show_moment_badges,
           u.leaderboard_hidden_at, e.rank as previous_rank
    from totals t
    join users u on u.id = t.user_id
    left join langs l on l.user_id = t.user_id
    left join earlier_ranks e on e.user_id = t.user_id
    order by t.total desc, u.username asc`);
}

function toEntry(r: Row, i: number, tiers: Map<string, Map<BadgeId, number>>, now: Date) {
  return {
    rank: i + 1,
    username: r.username,
    displayName: r.display_name,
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
  };
}

/**
 * The top 100, ties broken by username. `previousRank` is the place among everyone visible
 * `RANK_CHANGE_HOURS` earlier, or null with no time then.
 */
export async function getLeaderboard(
  db: Db,
  range: LeaderboardRange,
  now: Date = new Date(),
): Promise<LeaderboardResponse> {
  const rows = await rankedRows(db, range, now, null);
  const tiers = await bestTiers(
    db,
    rows.map((r) => r.id),
  );
  return {
    range,
    entries: rows.map((r, i) => ({
      ...toEntry(r, i, tiers, now),
      previousRank: r.previous_rank,
      // Every row leads somewhere: a public profile, or a switched-off one's private page.
      hasProfile: true,
    })),
  };
}

/**
 * Ranked by the public board's rules but with no top-100 cut. `previousRank` is left out, which
 * clients read as unknown.
 */
export async function getFriendsBoard(
  db: Db,
  me: string,
  friends: readonly string[],
  range: LeaderboardRange,
  now: Date,
): Promise<FriendsBoardResponse> {
  const rows = await rankedRows(db, range, now, { ids: [me, ...friends], me });
  const tiers = await bestTiers(
    db,
    rows.map((r) => r.id),
  );
  return {
    range,
    entries: rows.map((r, i) => ({
      ...toEntry(r, i, tiers, now),
      // Your own row, while staff hide you, has no page: your profile answers 404 to everyone.
      hasProfile: r.id === me ? r.leaderboard_hidden_at === null : true,
    })),
  };
}

/** Ids go as one array literal, as in `windowRows`: a friends board has no cap on them. */
export async function bestTiers(
  db: Db,
  userIds: readonly string[],
): Promise<Map<string, Map<BadgeId, number>>> {
  const byUser = new Map<string, Map<BadgeId, number>>();
  if (userIds.length === 0) return byUser;
  const rows = await db.execute<{ user_id: string; badge: string; tier: number }>(sql`
    select user_id, badge, max(tier)::int as tier from user_badges
    where user_id = any(${`{${userIds.join(",")}}`}::uuid[])
    group by 1, 2`);
  for (const r of rows) {
    if (!isBadgeId(r.badge)) continue;
    const mine = byUser.get(r.user_id) ?? new Map<BadgeId, number>();
    mine.set(r.badge, r.tier);
    byUser.set(r.user_id, mine);
  }
  return byUser;
}
