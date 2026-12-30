import { z } from "zod";
import { LEADERBOARD_RANGES, LEADERBOARD_SIZE, STATS_RANGES } from "../constants.js";
import { MAX_PINNED_BADGES } from "../row-styles.js";
import { badgeId, rowStyle, titleId } from "./common.js";

export const statsQuerySchema = z.object({
  range: z.enum(STATS_RANGES).default("7d"),
  tz: z.string().max(64).default("UTC"),
  /** Only sessions in this project (exact match). */
  project: z.string().trim().min(1).max(128).optional(),
  /** Only sessions in this language (exact match). */
  language: z.string().trim().min(1).max(64).optional(),
  /**
   * `false` leaves the all-time streak out of the answer, for a client that already has it: it's
   * the one figure that reads the user's whole history. Absent or `true`, it's included.
   */
  streak: z.stringbool().optional(),
});
export type StatsQuery = z.infer<typeof statsQuerySchema>;

export const statsResponseSchema = z.object({
  range: z.enum(STATS_RANGES),
  totalSeconds: z.number().int(),
  days: z.array(z.object({ day: z.iso.date(), seconds: z.number().int() })),
  languages: z.array(z.object({ language: z.string(), seconds: z.number().int() })),
  projects: z.array(z.object({ project: z.string(), seconds: z.number().int() })),
  /** Seconds per local [weekday][hour]: 7 rows, Monday first, of 24 hours. */
  heatmap: z
    .array(z.array(z.number().int()).length(24))
    .length(7)
    .default(() => Array.from({ length: 7 }, () => Array<number>(24).fill(0))),
  /** Consecutive local days with any coding, over all time, not just `range`. */
  streak: z
    .object({ current: z.number().int(), longest: z.number().int() })
    .default({ current: 0, longest: 0 }),
  highlights: z
    .object({
      activeDays: z.number().int(),
      /** Average over days with any coding, not over every day in the range. */
      dailyAverageSeconds: z.number().int(),
      bestDay: z.object({ day: z.iso.date(), seconds: z.number().int() }).nullable(),
    })
    .default({ activeDays: 0, dailyAverageSeconds: 0, bestDay: null }),
  editors: z.array(z.object({ editor: z.string(), seconds: z.number().int() })).default([]),
  lines: z
    .object({ added: z.number().int(), removed: z.number().int() })
    .default({ added: 0, removed: 0 }),
});
export type StatsResponse = z.infer<typeof statsResponseSchema>;
/** The stats answer to `streak=false`: everything but the streak. */
export type StatsWithoutStreak = Omit<StatsResponse, "streak">;

/** Today's total, for an editor's status bar. Far cheaper than the full stats. */
export const todayQuerySchema = z.object({ tz: z.string().max(64).default("UTC") });
export const todayResponseSchema = z.object({ day: z.iso.date(), seconds: z.number().int() });
export type TodayResponse = z.infer<typeof todayResponseSchema>;

export const leaderboardQuerySchema = z.object({
  range: z.enum(LEADERBOARD_RANGES).default("week"),
});

/** The name someone chose to show beside their username; never shown without it. Missing: none. */
const displayName = z.string().nullable().optional();

export const leaderboardEntrySchema = z.object({
  rank: z.number().int(),
  username: z.string(),
  displayName,
  avatarUrl: z.string().nullable(),
  totalSeconds: z.number().int(),
  topLanguage: z.string().nullable(),
  online: z.boolean(),
  /** The row's look; `plain` unless the user picked one their badges unlocked. */
  style: rowStyle.default("plain"),
  title: titleId.nullable().default(null),
  /** Pinned badges, each at the user's highest tier. */
  badges: z
    .array(z.object({ badge: badgeId, tier: z.number().int() }))
    .max(MAX_PINNED_BADGES)
    .default([]),
  /**
   * The person's place at the board's comparison point (`RANK_CHANGE_HOURS` ago), which can be
   * beyond the board's size; null if they had no time then (new); missing means unknown: show no
   * movement.
   */
  previousRank: z.number().int().min(1).nullable().optional(),
  /** They have a public profile at `/u/<username>`, so the row can link to it. */
  hasProfile: z.boolean().optional(),
});
export type LeaderboardEntry = z.infer<typeof leaderboardEntrySchema>;

export const leaderboardResponseSchema = z.object({
  range: z.enum(LEADERBOARD_RANGES),
  entries: z.array(leaderboardEntrySchema).max(LEADERBOARD_SIZE),
});
export type LeaderboardResponse = z.infer<typeof leaderboardResponseSchema>;

/**
 * `GET /v1/leaderboard/friends?range=`: you and your friends, ranked by the public board's rules.
 * Not capped at the board's 100: there's no cap on friends. No `previousRank` yet.
 */
export const friendsBoardResponseSchema = z.object({
  range: z.enum(LEADERBOARD_RANGES),
  entries: z.array(leaderboardEntrySchema),
});
export type FriendsBoardResponse = z.infer<typeof friendsBoardResponseSchema>;

/**
 * `GET /v1/users/:username/private`, the page a switched-off profile shows everyone: who they
 * are, already public on the board, and nothing else. Also what someone the owner blocked gets
 * instead of their profile, with `blockedYou`, and a staff-hidden account's friends, with `unavailable`.
 */
export const privateProfileSchema = z.object({
  username: z.string(),
  /** Missing on the "not available" page, which shows nothing but who they are. */
  displayName: z.string().nullable().optional(),
  avatarUrl: z.string().nullable(),
  blockedYou: z.boolean().optional(),
  /**
   * Hidden by staff, shown only to accepted friends (ADR 0030, decision 13): the page says it
   * isn't available right now, and nothing about why.
   */
  unavailable: z.boolean().optional(),
});
export type PrivateProfile = z.infer<typeof privateProfileSchema>;

/**
 * `GET /v1/users/:username`, someone's public profile: only what's already public, plus their
 * current streak. Never projects, days, hours, lines, editors, or their name or email.
 */
export const publicProfileSchema = z.object({
  username: z.string(),
  displayName,
  avatarUrl: z.string().nullable(),
  /** Each board they're in the top 100 of, exactly as that board has them. */
  boards: z.array(
    z.object({
      range: z.enum(LEADERBOARD_RANGES),
      rank: z.number().int(),
      totalSeconds: z.number().int(),
      /** As on the board's entry: null if new, missing if unknown. */
      previousRank: z.number().int().min(1).nullable().optional(),
    }),
  ),
  /** The last 7 days, on the board or not: the same window as the week's board. */
  week: z.object({ totalSeconds: z.number().int(), topLanguage: z.string().nullable() }),
  /** Coding right now, if they show their presence; the language only if they show that too. */
  codingNow: z.object({ language: z.string().nullable() }).nullable(),
  /** Consecutive days with any coding, in their own saved time zone (UTC until it's known). */
  streak: z.number().int(),
  /** Every badge they've earned, at its highest tier; moment badges only while they show them. */
  badges: z.array(z.object({ badge: badgeId, tier: z.number().int() })),
  /** Their row as the board draws it. */
  row: z.object({
    style: rowStyle,
    title: titleId.nullable(),
    badges: z.array(z.object({ badge: badgeId, tier: z.number().int() })).max(MAX_PINNED_BADGES),
  }),
});
export type PublicProfile = z.infer<typeof publicProfileSchema>;
