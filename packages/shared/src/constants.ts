/** Limits shared by clients and the server. Changing one is a contract change. */
export const LIMITS = {
  /** Max sessions per POST /v1/sessions request. */
  maxSessionsPerBatch: 500,
  /** Max length of a single session. Extensions split longer stretches of work. */
  maxSessionSeconds: 15 * 60,
  /** Sessions older than this are rejected (stale offline queues). */
  maxSessionAgeDays: 7,
  /** Tolerated clock skew between client and server. */
  clockSkewSeconds: 60,
  /** Max lines added/removed recorded for one session. */
  maxLinesPerSession: 100_000,
} as const;

/**
 * Friend requests one person can send per UTC day. There's no cap on friends or on pending
 * requests; this only stops someone flooding strangers.
 */
export const FRIEND_REQUESTS_PER_DAY = 20;

/**
 * Live-event streams (`GET /v1/me/events`) one person may hold open on one API server: a few tabs
 * and devices, not thousands of idle connections from one account.
 */
export const MAX_EVENT_STREAMS_PER_USER = 5;

/**
 * Acceptances one catch-up (`GET /v1/friends/notifications`) lists, and one "seen" call takes, so
 * whatever one page shows can be marked seen in one call; mark them and ask again for the rest.
 */
export const FRIEND_NOTIFICATIONS_PAGE = 500;

export type FriendEventType = "friend_request" | "friend_accepted";

export const PRESENCE = {
  /** Clients send a heartbeat this often while the user is active. */
  heartbeatSeconds: 60,
  /** A user is online if their last heartbeat is newer than this. */
  onlineWindowSeconds: 150,
} as const;

/** The `editor` values a session or presence update may send. */
export const EDITORS = ["vscode", "jetbrains", "vim", "other"] as const;
export type Editor = (typeof EDITORS)[number];

/** The `range` values your stats take: the last 7, 30 or 365 days. */
export const STATS_RANGES = ["7d", "30d", "365d"] as const;
export type StatsRange = (typeof STATS_RANGES)[number];

/** The boards: the last 24 hours, 7 days and 30 days. */
export const LEADERBOARD_RANGES = ["day", "week", "month"] as const;
export type LeaderboardRange = (typeof LEADERBOARD_RANGES)[number];

/** Entries on each public board. The friends board has no cap. */
export const LEADERBOARD_SIZE = 100;

/**
 * How far back each board looks for rank movement: the 24-hour board compares with an hour ago,
 * the 7- and 30-day boards with yesterday. The API ranks that moment; the web labels it.
 */
export const RANK_CHANGE_HOURS: Record<LeaderboardRange, number> = { day: 1, week: 24, month: 24 };

/**
 * Staff roles, least trusted first. Admins and moderators are appointed; super admins come from
 * the server's configuration.
 */
export const STAFF_ROLES = ["moderator", "admin", "super_admin"] as const;
export type StaffRole = (typeof STAFF_ROLES)[number];
/** The roles staff can appoint: every role but super admin. */
export const APPOINTABLE_STAFF_ROLES = ["moderator", "admin"] as const;
export type AppointableStaffRole = (typeof APPOINTABLE_STAFF_ROLES)[number];
