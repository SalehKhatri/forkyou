import { BADGE_IDS, BADGES, type BadgeId, type MeBadgesResponse } from "@forkyou/shared";
import { and, asc, eq, isNull, sql } from "drizzle-orm";
import type { Db } from "../db/client.js";
import { userBadges, users } from "../db/schema.js";
import { days, seconds } from "../lib/time.js";
import {
  activeDaysThisYear,
  anniversaryYears,
  fullWeekends,
  hasComeback,
  longestStreak,
  perfectWeeks,
  tiersReached,
} from "./badge-rules.js";
import type { RankStandings } from "./rank-badges.js";

export type EarnedTier = { badge: BadgeId; tier: number };

/** A session just stored, as much of it as the badge rules need. */
export type NewSession = { startedAt: Date; durationSeconds: number };

const HOUR = 3600;
/** Local hours, start inclusive and end exclusive, that count for the time-of-day badges. */
const WINDOWS = { "night-owl": [0, 5], "early-bird": [5, 7] } as const;
const WINDOW_BADGES = Object.keys(WINDOWS) as (keyof typeof WINDOWS)[];
const STREAKS = ["spark", "kindling", "bonfire", "centurion", "eternal"] as const;
const HOURS = ["seedling", "branching-out", "deep-roots", "evergreen"] as const;
/** The badges worked out from the full list of active local days. */
const FROM_ACTIVE_DAYS = [
  ...STREAKS,
  "perfect-week",
  "weekend-warrior",
  "comeback",
  "anniversary",
] as const;

/** Calendar day (YYYY-MM-DD) of `date` in `tz`. */
export const dayIn = (date: Date, tz: string) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: tz }).format(date);

/**
 * Seconds coded per local day, oldest first; only days that start in [from, to) if given. The
 * public profile's streak counts these same days (ADR 0027).
 */
export async function dayTotals(
  db: Db,
  userId: string,
  tz: string,
  range?: { from: Date; to: Date },
): Promise<{ day: string; seconds: number }[]> {
  const within = range
    ? sql`and started_at >= ${range.from.toISOString()}::timestamptz
          and started_at < ${range.to.toISOString()}::timestamptz`
    : sql``;
  return db.execute<{ day: string; seconds: number }>(sql`
    select to_char((started_at at time zone ${tz})::date, 'YYYY-MM-DD') as day,
           sum(duration_seconds)::int as seconds
    from coding_sessions where user_id = ${userId} ${within}
    group by 1 order by 1`);
}

/**
 * Seconds coded between `fromHour` and `toHour` on each local day, for the days with any; only
 * sessions that start in [from, to) if given. Each session is split across the hours it spans,
 * cut in absolute time, as on the profile's heatmap.
 */
async function windowTotals(
  db: Db,
  userId: string,
  tz: string,
  [fromHour, toHour]: readonly [number, number],
  range?: { from: Date; to: Date },
): Promise<{ day: string; seconds: number }[]> {
  const within = range
    ? sql`and started_at >= ${range.from.toISOString()}::timestamptz
          and started_at < ${range.to.toISOString()}::timestamptz`
    : sql``;
  return db.execute<{ day: string; seconds: number }>(sql`
    select to_char((h at time zone ${tz})::date, 'YYYY-MM-DD') as day,
           round(sum(extract(epoch from least(s.ended_at, h + interval '1 hour')
                                        - greatest(s.started_at, h))))::int as seconds
    from (select started_at, ended_at from coding_sessions
          where user_id = ${userId} ${within}) s,
         generate_series(date_trunc('hour', s.started_at, ${tz}), s.ended_at, interval '1 hour') h
    where h < s.ended_at
      and extract(hour from h at time zone ${tz}) >= ${fromHour}
      and extract(hour from h at time zone ${tz}) < ${toHour}
    group by 1`);
}

/**
 * The most languages with an hour or more each in one UTC calendar week, from the rollup; only
 * the weeks that contain `touched` days (UTC, YYYY-MM-DD) if given.
 */
async function mostLanguagesInAWeek(db: Db, userId: string, touched?: string[]): Promise<number> {
  const mondays = [...new Set((touched ?? []).map(utcMonday))];
  const weeks = touched
    ? sql`and date_trunc('week', day)::date in (${sql.join(
        mondays.map((m) => sql`${m}::date`),
        sql`, `,
      )})`
    : sql``;
  const [row] = await db.execute<{ n: number }>(sql`
    select coalesce(max(n), 0)::int as n from (
      select count(*) as n from (
        select date_trunc('week', day) as week, language
        from daily_stats where user_id = ${userId} ${weeks}
        group by 1, 2 having sum(seconds) >= ${HOUR}
      ) l group by week
    ) w`);
  return row?.n ?? 0;
}

/** The Monday (YYYY-MM-DD) of the UTC calendar week that contains `day`. */
function utcMonday(day: string): string {
  const date = new Date(day);
  date.setUTCDate(date.getUTCDate() - ((date.getUTCDay() + 6) % 7));
  return date.toISOString().slice(0, 10);
}

async function hoursCoded(db: Db, userId: string): Promise<number> {
  const [row] = await db.execute<{ s: number }>(sql`
    select coalesce(sum(seconds), 0)::bigint as s from daily_stats where user_id = ${userId}`);
  return Number(row?.s ?? 0) / HOUR;
}

/** Every tier from 1 to `reached`. */
const upTo = (badge: BadgeId, reached: number): EarnedTier[] =>
  Array.from({ length: reached }, (_, i) => ({ badge, tier: i + 1 }));

/** Whether `badge` still has a tier to earn. Anniversary always does: it comes every year. */
const open = (earned: Map<BadgeId, number>, badge: BadgeId) =>
  badge === "anniversary" || (earned.get(badge) ?? 0) < BADGES[badge].tiers.length;

export type Scope = {
  hours: boolean;
  /** UTC days whose weeks to check, or "all". */
  polyglot: string[] | "all" | false;
  activeDays: boolean;
  /** Local days to check for Marathon, or "all". */
  marathon: string[] | "all" | false;
  windows: (keyof typeof WINDOWS)[];
};

/** What each badge counts, as far as a user has got: the numbers behind tiers and progress. */
export type Measures = Partial<{
  hours: number;
  streak: number;
  nights: number;
  mornings: number;
  weekends: number;
  marathonHours: number;
  languagesInAWeek: number;
  perfectWeeks: number;
  comebacks: number;
  /** Anniversary: the finished years with enough active days, and the current year's count. */
  anniversaryYears: number[];
  activeDaysThisYear: number;
}>;

/** Which measure each badge counts. Rank badges and Anniversary are handled on their own. */
export const MEASURE_OF = {
  spark: "streak",
  kindling: "streak",
  bonfire: "streak",
  centurion: "streak",
  eternal: "streak",
  seedling: "hours",
  "branching-out": "hours",
  "deep-roots": "hours",
  evergreen: "hours",
  "night-owl": "nights",
  "early-bird": "mornings",
  "weekend-warrior": "weekends",
  marathon: "marathonHours",
  polyglot: "languagesInAWeek",
  "perfect-week": "perfectWeeks",
  comeback: "comebacks",
} as const satisfies Partial<Record<BadgeId, keyof Measures>>;

type CountKey = (typeof MEASURE_OF)[keyof typeof MEASURE_OF];

/** The tiers the measures reach. */
export function tiersFrom(measures: Measures): EarnedTier[] {
  const tiers: EarnedTier[] = [];
  for (const [badge, key] of Object.entries(MEASURE_OF) as [BadgeId, CountKey][]) {
    const value = measures[key];
    if (value !== undefined) tiers.push(...upTo(badge, tiersReached(badge, value)));
  }
  for (const year of measures.anniversaryYears ?? [])
    tiers.push({ badge: "anniversary", tier: year });
  return tiers;
}

/** What a user has got to, for the rules in `scope`. Reads only; stores nothing. */
export async function measure(
  db: Db,
  user: { id: string; tz: string; joined: Date },
  scope: Scope,
  now: Date,
): Promise<Measures> {
  const m: Measures = {};
  if (scope.hours) m.hours = await hoursCoded(db, user.id);
  if (scope.polyglot) {
    const touched = scope.polyglot === "all" ? undefined : scope.polyglot;
    m.languagesInAWeek = await mostLanguagesInAWeek(db, user.id, touched);
  }
  for (const badge of scope.windows) {
    const totals = await windowTotals(db, user.id, user.tz, WINDOWS[badge]);
    const n = totals.filter((t) => t.seconds >= HOUR).length;
    if (badge === "night-owl") m.nights = n;
    else m.mornings = n;
  }

  if (scope.activeDays || scope.marathon === "all") {
    const totals = await dayTotals(db, user.id, user.tz);
    const active = totals.map((t) => t.day);
    if (scope.activeDays) {
      m.streak = longestStreak(active);
      m.perfectWeeks = perfectWeeks(active);
      m.weekends = fullWeekends(active);
      m.comebacks = hasComeback(active) ? 1 : 0;
      const joined = dayIn(user.joined, user.tz);
      const today = dayIn(now, user.tz);
      m.anniversaryYears = anniversaryYears(active, joined, today);
      m.activeDaysThisYear = activeDaysThisYear(active, joined, today);
    }
    if (scope.marathon === "all") {
      m.marathonHours = Math.max(0, ...totals.map((t) => t.seconds)) / HOUR;
    }
  }
  if (Array.isArray(scope.marathon) && scope.marathon.length > 0) {
    const totals = await touchedDayTotals(db, user, scope.marathon);
    m.marathonHours = Math.max(0, ...totals.values()) / HOUR;
  }
  return m;
}

/** Seconds on each of the given local days that has any, read over a range covering them. */
async function touchedDayTotals(
  db: Db,
  user: { id: string; tz: string },
  localDays: string[],
): Promise<Map<string, number>> {
  const sorted = [...localDays].sort();
  const from = new Date(Date.parse(sorted[0] ?? "") - days(1));
  const to = new Date(Date.parse(sorted.at(-1) ?? "") + days(2));
  const totals = await dayTotals(db, user.id, user.tz, { from, to });
  return new Map(totals.filter((t) => localDays.includes(t.day)).map((t) => [t.day, t.seconds]));
}

/** Stores the tiers not yet earned and returns them. */
async function store(
  db: Db,
  userId: string,
  tiers: EarnedTier[],
  now: Date,
): Promise<EarnedTier[]> {
  if (tiers.length === 0) return [];
  const rows = await db
    .insert(userBadges)
    .values(tiers.map((t) => ({ userId, ...t, earnedAt: now })))
    .onConflictDoNothing()
    .returning({ badge: userBadges.badge, tier: userBadges.tier });
  return rows as EarnedTier[];
}

export async function loadUser(db: Db, userId: string) {
  const [row] = await db
    .select({ id: users.id, timeZone: users.timeZone, createdAt: users.createdAt })
    .from(users)
    .where(eq(users.id, userId));
  if (!row) return null;
  // Until the web has told us the user's zone, local rules use UTC (ADR 0026).
  return { id: row.id, tz: row.timeZone ?? "UTC", joined: row.createdAt };
}

/** Your best tier of each badge earned so far. */
export async function earnedSoFar(db: Db, userId: string): Promise<Map<BadgeId, number>> {
  const rows = await db
    .select({ badge: userBadges.badge, tier: sql<number>`max(${userBadges.tier})::int` })
    .from(userBadges)
    .where(eq(userBadges.userId, userId))
    .groupBy(userBadges.badge);
  return new Map(rows.map((r) => [r.badge as BadgeId, r.tier]));
}

/**
 * Awards the badges an upload may have earned (ADR 0026), for the sessions it just stored. Call
 * it after `ingestSessions` has committed.
 *
 * Guarantees:
 * - Idempotent: a tier is stored once (`on conflict do nothing`), so retries and concurrent
 *   uploads are safe. Rows are only added, never removed.
 * - Cheap when nothing can change: each rule runs only if these sessions could move it, and not
 *   once its top tier is earned. Hours and Polyglot read the `daily_stats` rollup; Marathon reads
 *   the local days the sessions touch; Night owl and Early bird run only when a session overlaps
 *   their hours; the streak, Perfect week, Weekend warrior, Comeback and Anniversary rules read
 *   the user's active local days, and only when the upload brought a day with no earlier coding.
 * - Rank badges aren't awarded here; they're awarded when a week ends.
 *
 * Returns the tiers newly earned.
 */
export async function awardBadgesForUpload(
  db: Db,
  userId: string,
  sessions: NewSession[],
  now: Date,
): Promise<EarnedTier[]> {
  if (sessions.length === 0) return [];
  const user = await loadUser(db, userId);
  if (!user) return [];
  const earned = await earnedSoFar(db, userId);

  const localDays = [...new Set(sessions.map((s) => dayIn(s.startedAt, user.tz)))];
  // A day with no coding before this upload: its total is no more than this upload's time that
  // day. (Re-sent sessions can make this true again; that only repeats a check.)
  const uploaded = new Map<string, number>();
  for (const s of sessions) {
    const day = dayIn(s.startedAt, user.tz);
    uploaded.set(day, (uploaded.get(day) ?? 0) + s.durationSeconds);
  }
  const needsDays = FROM_ACTIVE_DAYS.some((b) => open(earned, b));
  let newDay = false;
  if (needsDays) {
    const totals = await touchedDayTotals(db, user, localDays);
    newDay = localDays.some((day) => (totals.get(day) ?? 0) <= (uploaded.get(day) ?? 0));
  }

  const windows: (keyof typeof WINDOWS)[] = [];
  for (const badge of WINDOW_BADGES) {
    if (open(earned, badge) && (await crossedTheHour(db, user, sessions, badge))) {
      windows.push(badge);
    }
  }

  const scope: Scope = {
    hours: HOURS.some((b) => open(earned, b)),
    polyglot:
      open(earned, "polyglot") && sessions.map((s) => s.startedAt.toISOString().slice(0, 10)),
    activeDays: needsDays && newDay,
    marathon: open(earned, "marathon") && localDays,
    windows,
  };
  return store(db, userId, tiersFrom(await measure(db, user, scope, now)), now);
}

/**
 * The local day whose night (or morning) a session has time in, or null if it has none. Sessions
 * are at most 15 minutes long, so their first and last moments cover every hour in them.
 */
function windowDay(s: NewSession, tz: string, badge: keyof typeof WINDOWS): string | null {
  const [fromHour, toHour] = WINDOWS[badge];
  const hourOf = (d: Date) =>
    Number(
      new Intl.DateTimeFormat("en-GB", { timeZone: tz, hour: "numeric", hourCycle: "h23" }).format(
        d,
      ),
    );
  const end = new Date(s.startedAt.getTime() + seconds(s.durationSeconds) - 1);
  const inside = [s.startedAt, end].find((d) => hourOf(d) >= fromHour && hourOf(d) < toHour);
  return inside ? dayIn(inside, tz) : null;
}

/**
 * Whether these sessions took a night (or morning) past the hour it needs, so the count of such
 * days may have grown. Reads only the days they touch, so a night coder's uploads don't recount
 * every night each time.
 */
async function crossedTheHour(
  db: Db,
  user: { id: string; tz: string },
  sessions: NewSession[],
  badge: keyof typeof WINDOWS,
): Promise<boolean> {
  // An upper bound on this upload's time in the window, per day: a whole session counts.
  const uploaded = new Map<string, number>();
  for (const s of sessions) {
    const day = windowDay(s, user.tz, badge);
    if (day) uploaded.set(day, (uploaded.get(day) ?? 0) + s.durationSeconds);
  }
  if (uploaded.size === 0) return false;
  const starts = sessions.map((s) => s.startedAt.getTime());
  const range = {
    from: new Date(Math.min(...starts) - days(1)),
    to: new Date(Math.max(...starts) + days(1)),
  };
  const totals = await windowTotals(db, user.id, user.tz, WINDOWS[badge], range);
  return totals.some(
    (t) =>
      uploaded.has(t.day) && t.seconds >= HOUR && t.seconds - (uploaded.get(t.day) ?? 0) < HOUR,
  );
}

/**
 * Every badge a user has earned from their whole history, except the rank badges, for the
 * backfill (`db:award-badges`). Safe to run again: it only adds tiers not yet stored.
 */
export async function awardAllBadges(db: Db, userId: string, now: Date): Promise<EarnedTier[]> {
  const user = await loadUser(db, userId);
  if (!user) return [];
  return store(db, userId, tiersFrom(await measure(db, user, ALL, now)), now);
}

/** Every rule at once: the backfill and the badges page need all of them. */
const ALL: Scope = {
  hours: true,
  polyglot: "all",
  activeDays: true,
  marathon: "all",
  windows: WINDOW_BADGES,
};

/**
 * Your badges (`GET /v1/me/badges`): every tier earned, and progress on every badge in the
 * catalogue. Rank progress comes from `standings`, the weekly ranking. Reads only.
 */
export async function getMyBadges(
  db: Db,
  userId: string,
  standings: RankStandings,
  now: Date,
): Promise<MeBadgesResponse> {
  const user = await loadUser(db, userId);
  const [rows, m] = await Promise.all([
    db
      .select()
      .from(userBadges)
      .where(eq(userBadges.userId, userId))
      .orderBy(asc(userBadges.earnedAt), asc(userBadges.badge), asc(userBadges.tier)),
    user ? measure(db, user, ALL, now) : Promise.resolve({} as Measures),
  ]);
  const rank = standings.weeks[userId] ?? { top10: 0, podium: 0, champion: 0 };
  const counted: Partial<Record<BadgeId, number>> = {
    "top-10": rank.top10,
    podium: rank.podium,
    champion: rank.champion,
    anniversary: m.activeDaysThisYear ?? 0,
  };
  for (const [badge, key] of Object.entries(MEASURE_OF) as [BadgeId, CountKey][]) {
    counted[badge] = m[key] ?? 0;
  }

  return {
    earned: rows.map((r) => ({
      badge: r.badge as BadgeId,
      tier: r.tier,
      earnedAt: r.earnedAt.toISOString(),
      seen: r.seenAt !== null,
    })),
    progress: BADGE_IDS.map((badge) => {
      const value = Math.floor((counted[badge] ?? 0) * 10) / 10;
      const tiers = BADGES[badge].tiers;
      const next = badge === "anniversary" ? tiers[0] : tiers.find((t) => value < t);
      return { badge, value, next: next ?? null };
    }),
  };
}

/** Marks tiers as celebrated (`POST /v1/me/badges/seen`). Already-seen tiers keep their time. */
export async function markBadgesSeen(
  db: Db,
  userId: string,
  tiers: EarnedTier[],
  now: Date,
): Promise<void> {
  const pairs = sql.join(
    tiers.map((t) => sql`(${t.badge}, ${t.tier}::int)`),
    sql`, `,
  );
  await db
    .update(userBadges)
    .set({ seenAt: now })
    .where(
      and(
        eq(userBadges.userId, userId),
        isNull(userBadges.seenAt),
        sql`(${userBadges.badge}, ${userBadges.tier}) in (${pairs})`,
      ),
    );
}
