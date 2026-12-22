import { z } from "zod";
import { BADGE_IDS, type BadgeId } from "./badges.js";
import {
  APPOINTABLE_STAFF_ROLES,
  EDITORS,
  FRIEND_NOTIFICATIONS_PAGE,
  LEADERBOARD_RANGES,
  LEADERBOARD_SIZE,
  LIMITS,
  STAFF_ROLES,
  STATS_RANGES,
} from "./constants.js";
import {
  MAX_PINNED_BADGES,
  ROW_STYLE_IDS,
  type RowStyle,
  TITLE_IDS,
  type TitleId,
} from "./row-styles.js";

const badgeId = z.enum(BADGE_IDS as [BadgeId, ...BadgeId[]]);
const rowStyle = z.enum(ROW_STYLE_IDS as [RowStyle, ...RowStyle[]]);
const titleId = z.enum(TITLE_IDS as [TitleId, ...TitleId[]]);

// ---------------------------------------------------------------- ingestion

/** One closed coding session, as sent by an editor extension. */
export const sessionInputSchema = z.object({
  /** Client-generated UUID. Makes retries idempotent. */
  id: z.uuid(),
  /** When the session started (ISO 8601 with offset). */
  startedAt: z.iso.datetime({ offset: true }),
  durationSeconds: z.number().int().min(1).max(LIMITS.maxSessionSeconds),
  language: z.string().trim().min(1).max(64),
  project: z.string().trim().min(1).max(128).optional(),
  editor: z.enum(EDITORS),
  linesAdded: z.number().int().min(0).max(LIMITS.maxLinesPerSession).default(0),
  linesRemoved: z.number().int().min(0).max(LIMITS.maxLinesPerSession).default(0),
});
export type SessionInput = z.input<typeof sessionInputSchema>;
export type Session = z.output<typeof sessionInputSchema>;

export const sessionBatchSchema = z.object({
  sessions: z.array(sessionInputSchema).min(1).max(LIMITS.maxSessionsPerBatch),
});
export type SessionBatch = z.input<typeof sessionBatchSchema>;

export const REJECTION_REASONS = [
  "future_start",
  "too_old",
  "overlaps_existing",
  "overlaps_in_batch",
] as const;
export type RejectionReason = (typeof REJECTION_REASONS)[number];

export const ingestResultSchema = z.object({
  accepted: z.number().int(),
  duplicates: z.number().int(),
  rejected: z.array(z.object({ id: z.uuid(), reason: z.enum(REJECTION_REASONS) })),
});
export type IngestResult = z.infer<typeof ingestResultSchema>;

// ---------------------------------------------------------------- presence

export const presenceInputSchema = z.object({
  online: z.boolean(),
  /** Language currently being edited; shown as "coding in X" when the user allows it. */
  language: z.string().trim().min(1).max(64).optional(),
  editor: z.enum(EDITORS).optional(),
});
export type PresenceInput = z.input<typeof presenceInputSchema>;

export const onlineUserSchema = z.object({
  username: z.string(),
  avatarUrl: z.string().nullable(),
  language: z.string().nullable(),
  lastSeenAt: z.iso.datetime(),
});
export type OnlineUser = z.infer<typeof onlineUserSchema>;

// ---------------------------------------------------------------- reads

export const statsQuerySchema = z.object({
  range: z.enum(STATS_RANGES).default("7d"),
  tz: z.string().max(64).default("UTC"),
  /** Only sessions in this project (exact match). Same limits as a session's project. */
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
  // Added after 2.0. Defaults let clients read responses from servers that predate them.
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

export const leaderboardEntrySchema = z.object({
  rank: z.number().int(),
  username: z.string(),
  avatarUrl: z.string().nullable(),
  totalSeconds: z.number().int(),
  topLanguage: z.string().nullable(),
  online: z.boolean(),
  // Added later (now ADR 0026). Defaults let clients read responses from servers that predate them.
  /** The row's look; `plain` unless the user picked one their badges unlocked. */
  style: rowStyle.default("plain"),
  /** A title under the name, or null. */
  title: titleId.nullable().default(null),
  /** Up to three pinned badges, each at the user's highest tier. */
  badges: z
    .array(z.object({ badge: badgeId, tier: z.number().int() }))
    .max(MAX_PINNED_BADGES)
    .default([]),
  /**
   * Added later (now ADR 0023), with three meanings a client must keep apart: the person's place
   * at the board's comparison point (`RANK_CHANGE_HOURS` ago), which can be beyond the board's
   * size; null if they had no time then (new); missing if the server predates it (unknown: show no
   * movement).
   */
  previousRank: z.number().int().min(1).nullable().optional(),
  /**
   * Added later (now ADR 0027): they have a public profile at `/u/<username>`, so the row can
   * link to it. Missing (a server that predates it) means no link, the same as false.
   */
  hasProfile: z.boolean().optional(),
});
export type LeaderboardEntry = z.infer<typeof leaderboardEntrySchema>;

export const leaderboardResponseSchema = z.object({
  range: z.enum(LEADERBOARD_RANGES),
  entries: z.array(leaderboardEntrySchema).max(LEADERBOARD_SIZE),
});
export type LeaderboardResponse = z.infer<typeof leaderboardResponseSchema>;

/**
 * `GET /v1/leaderboard/friends?range=`: you and your friends, ranked by the public board's rules
 * (ADR 0027). Not capped at the board's 100: there's no cap on friends. No `previousRank` yet.
 */
export const friendsBoardResponseSchema = z.object({
  range: z.enum(LEADERBOARD_RANGES),
  entries: z.array(leaderboardEntrySchema),
});
export type FriendsBoardResponse = z.infer<typeof friendsBoardResponseSchema>;

/**
 * `GET /v1/users/:username/private`, the page a switched-off profile shows everyone (ADR 0027):
 * who they are, already public on the board, and nothing else. Also what someone the owner blocked
 * gets instead of their profile, with `blockedYou` (added later: read missing as false).
 */
export const privateProfileSchema = z.object({
  username: z.string(),
  avatarUrl: z.string().nullable(),
  blockedYou: z.boolean().optional(),
});
export type PrivateProfile = z.infer<typeof privateProfileSchema>;

/**
 * `GET /v1/users/:username`, someone's public profile (ADR 0027): only what's already public, plus
 * their current streak. Never projects, days, hours, lines, editors, or their name or email.
 */
export const publicProfileSchema = z.object({
  username: z.string(),
  avatarUrl: z.string().nullable(),
  /** Each board they're in the top 100 of, exactly as that board has them. */
  boards: z.array(
    z.object({
      range: z.enum(LEADERBOARD_RANGES),
      rank: z.number().int(),
      totalSeconds: z.number().int(),
      /** As on the board's entry (ADR 0023): null if new, missing if unknown. */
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
  /** Their row as the board draws it (ADR 0026). */
  row: z.object({
    style: rowStyle,
    title: titleId.nullable(),
    badges: z.array(z.object({ badge: badgeId, tier: z.number().int() })).max(MAX_PINNED_BADGES),
  }),
});
export type PublicProfile = z.infer<typeof publicProfileSchema>;

// ---------------------------------------------------------------- friends (ADR 0027)

/**
 * Where sign-in may send you back to (`/api/auth/github?next=…`): a friend link's page
 * (`/f/<token>`), a profile (`/u/<username>`) or the friends board
 * (`/leaderboard?range=week&board=friends`), so following one signed out doesn't lose it. Only
 * these exact shapes, never anything else, so `next` can't be used to send people to another site.
 */
export const signInReturnSchema = z
  .string()
  .regex(
    /^\/(?:f\/[A-Za-z0-9_-]{20,100}|u\/[A-Za-z0-9-]{1,39}|leaderboard\?range=(?:day|week|month)&board=friends)$/,
  );

/** A friend link's token, as it appears in the link (`/f/<token>`). */
const friendLinkToken = z.string().min(20).max(100);

/**
 * `POST /v1/friends/requests`: ask someone to be your friend, by their username or with the token
 * from their friend link (ADR 0027). A link reaches its owner even when their profile is off.
 */
export const friendRequestSchema = z.union([
  z.object({ username: z.string().trim().min(1).max(39) }),
  z.object({ token: friendLinkToken }),
]);
export type FriendRequest = z.infer<typeof friendRequestSchema>;

/** `POST /v1/me/friend-link`: your new friend link's token. Shown once; only its hash is kept. */
export const friendLinkCreatedSchema = z.object({ token: z.string() });
export type FriendLinkCreated = z.infer<typeof friendLinkCreatedSchema>;

/** `POST /v1/friends/links/resolve`: whose link this is, for the page a friend link opens. */
export const friendLinkResolveSchema = z.object({ token: friendLinkToken });
export type FriendLinkResolve = z.infer<typeof friendLinkResolveSchema>;

export const friendLinkOwnerSchema = z.object({
  username: z.string(),
  avatarUrl: z.string().nullable(),
  /**
   * How you're connected already: `self` when it's your own link, `blocked` if you blocked them,
   * `blocked_you` if they blocked you (added later).
   */
  status: z.enum(["none", "outgoing", "incoming", "friends", "self", "blocked", "blocked_you"]),
});
export type FriendLinkOwner = z.infer<typeof friendLinkOwnerSchema>;

/** `POST /v1/friends/blocks`: block someone, by username. */
export const friendBlockSchema = z.object({ username: z.string().trim().min(1).max(39) });
export type FriendBlock = z.infer<typeof friendBlockSchema>;

/**
 * `POST /v1/friends/blocks`: whether they're blocked now. `false` for an unknown name and for
 * someone hidden by staff with nothing between you, alike, so it reveals nothing. Someone whose
 * profile is off can be blocked like anyone else.
 */
export const friendBlockResultSchema = z.object({ blocked: z.boolean() });
export type FriendBlockResult = z.infer<typeof friendBlockResultSchema>;

/** Someone in your friends list, or on either end of a request. */
const friendPersonSchema = z.object({
  username: z.string(),
  avatarUrl: z.string().nullable(),
  /** When you became friends, or when the request was sent. */
  since: z.iso.datetime(),
});

/** `GET /v1/friends`: your friends and the requests waiting on either side, newest first. */
export const friendsResponseSchema = z.object({
  friends: z.array(friendPersonSchema),
  /** Requests others sent you, for you to accept or decline. */
  incoming: z.array(friendPersonSchema),
  /** Requests you sent that haven't been answered. */
  outgoing: z.array(friendPersonSchema),
  /** People you've blocked; `since` is when. Defaults for servers that predate blocks. */
  blocked: z.array(friendPersonSchema).default([]),
  /** Your friend link, if it's on: only when you made it, since the link itself is shown once. */
  link: z.object({ createdAt: z.iso.datetime() }).nullable().default(null),
});
export type FriendsResponse = z.infer<typeof friendsResponseSchema>;

/**
 * `POST /v1/friends/requests`: `pending` once your request is waiting for them, `friends` if they
 * had already asked you, so your request accepted theirs.
 */
export const friendRequestResultSchema = z.object({ status: z.enum(["pending", "friends"]) });
export type FriendRequestResult = z.infer<typeof friendRequestResultSchema>;

/**
 * `GET /v1/friends/status/:username`: how you're connected to someone, for their profile's "Add
 * friend" button. `none` for anyone you have nothing with, an unknown name included, so it never
 * says whether an account exists. `blocked` when you blocked them, `blocked_you` when they blocked
 * you (ADR 0027, added later).
 */
export const friendStatusSchema = z.object({
  status: z.enum(["none", "outgoing", "incoming", "friends", "blocked", "blocked_you", "self"]),
});
export type FriendStatus = z.infer<typeof friendStatusSchema>;

/**
 * The data of each event on `GET /v1/me/events` (Server-Sent Events, ADR 0027). The event's name
 * is what happened (`friend_request`, `friend_accepted`); this says who, with their avatar (added
 * later, so an older server's event reads as `null`).
 */
export const friendEventDataSchema = z.object({
  username: z.string(),
  avatarUrl: z.string().nullable().default(null),
});
export type FriendEventData = z.infer<typeof friendEventDataSchema>;

/**
 * `GET /v1/friends/notifications`: what a returning tab missed. How many requests wait for you,
 * and who accepted yours since you last saw it (`POST /v1/friends/notifications/seen` clears them).
 */
export const friendNotificationsSchema = z.object({
  incoming: z.number().int().min(0),
  accepted: z.array(z.object({ username: z.string(), avatarUrl: z.string().nullable() })),
});
export type FriendNotifications = z.infer<typeof friendNotificationsSchema>;

/**
 * `POST /v1/friends/notifications/seen`: the acceptances the web showed, by username. Only those
 * are marked seen, so one that arrived after the tab last looked is never lost.
 */
export const friendNotificationsSeenSchema = z.object({
  usernames: z
    .array(z.string().regex(/^[A-Za-z0-9-]{1,39}$/, "Not a username"))
    .min(1)
    .max(FRIEND_NOTIFICATIONS_PAGE),
});
export type FriendNotificationsSeen = z.infer<typeof friendNotificationsSeenSchema>;

export const meResponseSchema = z.object({
  id: z.uuid(),
  username: z.string(),
  name: z.string().nullable(),
  avatarUrl: z.string().nullable(),
  showPresence: z.boolean(),
  showLanguage: z.boolean(),
  /**
   * The maintainer has hidden this account from the leaderboard (ADR 0024). Stats are unaffected.
   * Defaults to false so clients still accept responses from servers that predate it.
   */
  leaderboardHidden: z.boolean().default(false),
  /**
   * Why, if the maintainer chose to show it (ADR 0024); otherwise null. The data export always
   * includes the reason. Defaults to null so clients accept servers that predate it.
   */
  leaderboardHiddenReason: z.string().nullable().default(null),
  /**
   * The signed-in user's own staff role (ADR 0024), or null. Never returned for anyone else.
   * Defaults to null so clients accept servers that predate it.
   */
  staffRole: z.enum(STAFF_ROLES).nullable().default(null),
  /**
   * Show your moment badges (Night owl, Early bird, Weekend warrior, Marathon) to others; off by
   * default (ADR 0026). Defaults to false so clients accept servers that predate it.
   */
  showMomentBadges: z.boolean().default(false),
  /**
   * Your public profile at `/u/<username>` is on (ADR 0027); on by default. Defaults to true so
   * clients accept servers that predate it.
   */
  profilePublic: z.boolean().default(true),
  /**
   * The language your editor last reported, shown in "Coding right now" while `showLanguage` is on.
   * Only ever your own. Defaults to null so clients accept servers that predate it.
   */
  presenceLanguage: z.string().nullable().default(null),
  /**
   * Your row on the board as you chose it (ADR 0026). Others may see less: anything from a moment
   * badge is left out while `showMomentBadges` is off. Defaults for servers that predate it.
   */
  row: z
    .object({
      style: rowStyle,
      title: titleId.nullable(),
      pinnedBadges: z.array(badgeId).max(MAX_PINNED_BADGES),
    })
    .default({ style: "plain", title: null, pinnedBadges: [] }),
  /**
   * The time zone saved for your badges (ADR 0026), from the last stats request that sent one, or
   * null until then. Only ever your own: the profile draws your first week in it on the server.
   * Defaults to null so clients accept servers that predate it.
   */
  timeZone: z.string().nullable().default(null),
  createdAt: z.iso.datetime(),
});
export type MeResponse = z.infer<typeof meResponseSchema>;

export const settingsUpdateSchema = z.object({
  showPresence: z.boolean().optional(),
  showLanguage: z.boolean().optional(),
  showMomentBadges: z.boolean().optional(),
  profilePublic: z.boolean().optional(),
});
export type SettingsUpdate = z.input<typeof settingsUpdateSchema>;

/**
 * Body of `PATCH /v1/me/row`: any of the three, each one you've unlocked (ADR 0026). `title: null`
 * removes the title; `pinnedBadges: []` unpins everything.
 */
export const rowUpdateSchema = z.object({
  style: rowStyle.optional(),
  title: titleId.nullable().optional(),
  pinnedBadges: z
    .array(badgeId)
    .max(MAX_PINNED_BADGES)
    .refine((ids) => new Set(ids).size === ids.length, "Pin each badge once")
    .optional(),
});
export type RowUpdate = z.input<typeof rowUpdateSchema>;

export const apiKeyCreateSchema = z.object({
  name: z.string().trim().min(1).max(64),
});

export const apiKeySchema = z.object({
  id: z.uuid(),
  name: z.string(),
  prefix: z.string(),
  lastUsedAt: z.iso.datetime().nullable(),
  createdAt: z.iso.datetime(),
});
export type ApiKey = z.infer<typeof apiKeySchema>;

/** Returned once, at creation. The plaintext key is never retrievable again. */
export const apiKeyCreatedSchema = apiKeySchema.extend({ key: z.string() });
export type ApiKeyCreated = z.infer<typeof apiKeyCreatedSchema>;

// ---------------------------------------------------------------- badges (ADR 0026)

/** `GET /v1/me/badges`: what you've earned, and how far you are with every badge. */
export const meBadgesResponseSchema = z.object({
  /** Every tier earned, oldest first. `seen` stays false until the web has celebrated it. */
  earned: z.array(
    z.object({
      badge: badgeId,
      tier: z.number().int(),
      earnedAt: z.iso.datetime(),
      seen: z.boolean(),
    }),
  ),
  /**
   * One entry per badge in the catalogue: `value` in the badge's unit (`BADGES[badge].unit`),
   * and the threshold of the next tier, or null once every tier is earned. Anniversary's value
   * is the current year's active days, and its next is always the year's threshold.
   */
  progress: z.array(
    z.object({ badge: badgeId, value: z.number(), next: z.number().int().nullable() }),
  ),
});
export type MeBadgesResponse = z.infer<typeof meBadgesResponseSchema>;

/** Body of `POST /v1/me/badges/seen`: the tiers the web has just celebrated. */
export const badgesSeenSchema = z.object({
  tiers: z
    .array(z.object({ badge: badgeId, tier: z.number().int().positive() }))
    .min(1)
    .max(100),
});
export type BadgesSeen = z.input<typeof badgesSeenSchema>;

// ---------------------------------------------------------------- your data

/** Body of `DELETE /v1/me`: the username, typed again, so an account is never deleted by accident. */
export const accountDeleteSchema = z.object({ confirm: z.string() });
export type AccountDelete = z.input<typeof accountDeleteSchema>;

/** One stored coding session, as included in a data export. */
export const exportedSessionSchema = z.object({
  id: z.uuid(),
  startedAt: z.iso.datetime(),
  endedAt: z.iso.datetime(),
  durationSeconds: z.number().int(),
  language: z.string(),
  project: z.string().nullable(),
  editor: z.enum(EDITORS),
  linesAdded: z.number().int(),
  linesRemoved: z.number().int(),
  receivedAt: z.iso.datetime(),
});

/** `GET /v1/me/export`: everything ForkYou stores about the signed-in user. */
export const accountExportSchema = z.object({
  exportedAt: z.iso.datetime(),
  user: meResponseSchema.extend({
    githubId: z.number().int(),
    lastSeenAt: z.iso.datetime().nullable(),
    presenceEditor: z.string().nullable(),
    /** The time zone saved from your latest stats request (ADR 0026), or null until then. */
    timeZone: z.string().nullable(),
    /**
     * When you made your friend link (ADR 0027), or null; never the link, of which only a hash is
     * kept. Defaults so exports from servers that predate it still parse.
     */
    friendLinkCreatedAt: z.iso.datetime().nullable().default(null),
  }),
  /** Every badge tier you've earned, oldest first (ADR 0026). */
  badges: z.array(
    z.object({
      badge: z.string(),
      tier: z.number().int(),
      earnedAt: z.iso.datetime(),
      seenAt: z.iso.datetime().nullable(),
    }),
  ),
  apiKeys: z.array(apiKeySchema.extend({ revokedAt: z.iso.datetime().nullable() })),
  sessions: z.array(exportedSessionSchema),
  /**
   * Your friends and the requests on either side (ADR 0027). Defaults to empty so exports from
   * servers that predate it still parse.
   */
  friends: z
    .array(
      z.object({
        username: z.string(),
        status: z.enum(["friends", "incoming", "outgoing"]),
        since: z.iso.datetime(),
      }),
    )
    .default([]),
  /** The people you've blocked, and when (ADR 0027). Defaults to empty, like `friends`. */
  blocked: z.array(z.object({ username: z.string(), since: z.iso.datetime() })).default([]),
});
export type AccountExport = z.infer<typeof accountExportSchema>;

/** Error envelope returned by every non-2xx API response. */
export const apiErrorSchema = z.object({
  error: z.object({ code: z.string(), message: z.string() }),
});
export type ApiError = z.infer<typeof apiErrorSchema>;

// ---------------------------------------------------------------- staff (ADR 0024)

/** PUT /v1/staff/members/:username: appoint someone, or change their role. */
export const staffAppointSchema = z.object({ role: z.enum(APPOINTABLE_STAFF_ROLES) });
export type StaffAppoint = z.infer<typeof staffAppointSchema>;

export const staffMemberSchema = z.object({
  username: z.string(),
  avatarUrl: z.string().nullable(),
  role: z.enum(STAFF_ROLES),
});
export type StaffMember = z.infer<typeof staffMemberSchema>;

/** PUT /v1/staff/users/:username/leaderboard-hidden. */
export const leaderboardHideSchema = z.object({
  reason: z.string().trim().min(1).max(500),
  /** Also show the reason on the user's dashboard (ADR 0024). It's in their export either way. */
  showReason: z.boolean().default(false),
});
export type LeaderboardHide = z.infer<typeof leaderboardHideSchema>;

export const hiddenAccountSchema = z.object({
  username: z.string(),
  hiddenAt: z.iso.datetime(),
  reason: z.string().nullable(),
  reasonVisible: z.boolean(),
});
export type HiddenAccount = z.infer<typeof hiddenAccountSchema>;

/** GET /v1/staff/audit: newest first; pass `next` back as `before` for the following page. */
export const auditQuerySchema = z.object({
  /** An opaque cursor from a previous page's `next`. */
  before: z.string().max(100).optional(),
  limit: z.coerce.number().int().min(1).max(200).default(50),
});

export const auditEntrySchema = z.object({
  id: z.uuid(),
  action: z.string(),
  /** Usernames, or null once that account has been deleted. */
  actor: z.string().nullable(),
  target: z.string().nullable(),
  details: z.record(z.string(), z.unknown()),
  createdAt: z.iso.datetime(),
});
export type AuditEntry = z.infer<typeof auditEntrySchema>;

export const auditPageSchema = z.object({
  entries: z.array(auditEntrySchema),
  /** Cursor for the next (older) page, or null when this is the last. */
  next: z.string().nullable(),
});
export type AuditPage = z.infer<typeof auditPageSchema>;

/**
 * GET /v1/staff/users: find accounts by username, ignoring case. Without `q`, the most recently
 * seen accounts. GitHub usernames are at most 39 characters.
 */
export const staffUserSearchSchema = z.object({
  q: z.string().trim().max(39).default(""),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});
export type StaffUserSearch = z.infer<typeof staffUserSearchSchema>;

/** One account in staff search results: enough to pick the right one. */
export const staffUserListItemSchema = z.object({
  username: z.string(),
  avatarUrl: z.string().nullable(),
  staffRole: z.enum(STAFF_ROLES).nullable(),
  hidden: z.boolean(),
  lastSeenAt: z.iso.datetime().nullable(),
});
export type StaffUserListItem = z.infer<typeof staffUserListItemSchema>;

/** GET /v1/staff/users/:username takes the stats range and time zone, but no project filter. */
export const staffUserQuerySchema = statsQuerySchema.pick({ range: true, tz: true });

/**
 * What staff see when reviewing an account (ADR 0024). Never project names, API keys or tokens:
 * `stats.projects` is always empty.
 */
export const staffUserSchema = z.object({
  username: z.string(),
  name: z.string().nullable(),
  avatarUrl: z.string().nullable(),
  createdAt: z.iso.datetime(),
  lastSeenAt: z.iso.datetime().nullable(),
  staffRole: z.enum(STAFF_ROLES).nullable(),
  leaderboard: z.object({
    hidden: z.boolean(),
    hiddenAt: z.iso.datetime().nullable(),
    reason: z.string().nullable(),
    reasonVisible: z.boolean(),
  }),
  apiKeys: z.object({ active: z.number().int(), lastUsedAt: z.iso.datetime().nullable() }),
  /** Seconds in the last 24 hours, 7 days and 30 days: the leaderboard's windows. */
  recent: z.object({ day: z.number().int(), week: z.number().int(), month: z.number().int() }),
  stats: statsResponseSchema,
});
export type StaffUser = z.infer<typeof staffUserSchema>;

/**
 * GET /v1/staff/overview: the whole service at a glance, for staff. Days are UTC calendar days,
 * because the numbers come from the `daily_stats` rollup. Cached for up to a minute.
 */
export const staffOverviewSchema = z.object({
  generatedAt: z.iso.datetime(),
  users: z.object({
    total: z.number().int(),
    /** Super admins who have signed in, admins and moderators. */
    staff: z.number().int(),
    hiddenFromLeaderboard: z.number().int(),
  }),
  /** Distinct users who coded today, in the last 7 days and in the last 30 days (UTC days). */
  activeUsers: z.object({
    today: z.number().int(),
    week: z.number().int(),
    month: z.number().int(),
  }),
  /** People coding right now who allow being shown online; others aren't counted. */
  onlineNow: z.number().int(),
  /** The last 30 UTC days, oldest first, zero-filled. */
  days: z.array(
    z.object({
      day: z.iso.date(),
      signups: z.number().int(),
      activeUsers: z.number().int(),
      seconds: z.number().int(),
    }),
  ),
  /** Top 10 languages over the last 30 UTC days. */
  languages: z.array(z.object({ language: z.string(), seconds: z.number().int() })),
  /** Every editor over the last 7 days (rolling), which reads raw sessions, so it's shorter. */
  editors: z.array(z.object({ editor: z.string(), seconds: z.number().int() })),
});
export type StaffOverview = z.infer<typeof staffOverviewSchema>;

/** Why an account is in the review queue (ADR 0024). A flag only asks for a human to look. */
export const reviewFlagSchema = z.discriminatedUnion("kind", [
  /** An unbroken stretch: no gap between sessions longer than the allowed break. */
  z.object({
    kind: z.literal("no_breaks"),
    from: z.iso.datetime(),
    to: z.iso.datetime(),
    seconds: z.number().int(),
  }),
  /** This week's time is far above the weeks before it. */
  z.object({
    kind: z.literal("sudden_jump"),
    weekSeconds: z.number().int(),
    /** Their average week over the previous three. */
    baselineWeekSeconds: z.number().int(),
  }),
]);
export type ReviewFlag = z.infer<typeof reviewFlagSchema>;

export const reviewQueueEntrySchema = z.object({
  username: z.string(),
  avatarUrl: z.string().nullable(),
  /** Seconds over the last 7 UTC days, the queue's sort order. */
  weekSeconds: z.number().int(),
  flags: z.array(reviewFlagSchema),
});
export type ReviewQueueEntry = z.infer<typeof reviewQueueEntrySchema>;

/** POST /v1/staff/users/:username/review-dismiss: "looked at it, it's fine". */
export const reviewDismissSchema = z.object({ note: z.string().trim().max(500).optional() });
export type ReviewDismiss = z.infer<typeof reviewDismissSchema>;
