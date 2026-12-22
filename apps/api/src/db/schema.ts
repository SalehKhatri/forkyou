import { sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  check,
  date,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";

const timestamps = {
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
};

export const users = pgTable(
  "users",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    githubId: bigint("github_id", { mode: "number" }).notNull().unique(),
    username: text("username").notNull().unique(),
    name: text("name"),
    avatarUrl: text("avatar_url"),

    // Privacy settings
    showPresence: boolean("show_presence").notNull().default(true),
    showLanguage: boolean("show_language").notNull().default(true),
    /** Moment badges (ADR 0014) say when and how long you code, so they're private by default. */
    showMomentBadges: boolean("show_moment_badges").notNull().default(false),
    /** Your page at `/u/<username>` (ADR 0012). On by default: everything on it is public anyway. */
    profilePublic: boolean("profile_public").notNull().default(true),

    /**
     * IANA time zone from the user's latest `/v1/me/stats?tz=` request, or null until then. Used
     * only for the badges' local days, nights, mornings and weeks (ADR 0014) and the days of the
     * streak on the public profile (ADR 0012). Never shown to anyone.
     */
    timeZone: text("time_zone"),

    /**
     * Your leaderboard row (ADR 0015): a style, a title and up to three pinned badge ids, each from
     * the catalogues in packages/shared and checked against `user_badges` when saved. Defaults are
     * the plain row.
     */
    rowStyle: text("row_style").notNull().default("plain"),
    title: text("title"),
    pinnedBadges: text("pinned_badges").array().notNull().default(sql`'{}'::text[]`),

    // Presence: online = last_seen_at within the window AND not signed off since.
    lastSeenAt: timestamp("last_seen_at", { withTimezone: true }),
    offlineAt: timestamp("offline_at", { withTimezone: true }),
    presenceLanguage: text("presence_language"),
    presenceEditor: text("presence_editor"),

    // Moderation (ADR 0007, 0008): set by the maintainer to keep an account off the leaderboard.
    // The reason is always in the user's data export; it's shown on their dashboard only if the
    // maintainer chose to.
    leaderboardHiddenAt: timestamp("leaderboard_hidden_at", { withTimezone: true }),
    leaderboardHiddenReason: text("leaderboard_hidden_reason"),
    leaderboardHiddenReasonVisible: boolean("leaderboard_hidden_reason_visible")
      .notNull()
      .default(false),

    // Friend requests sent on one UTC day (ADR 0017), for FRIEND_REQUESTS_PER_DAY. A counter rather
    // than a count of rows, because a cancelled or declined request deletes its row.
    friendRequestsDay: date("friend_requests_day", { mode: "string" }),
    friendRequestsSent: integer("friend_requests_sent").notNull().default(0),
    /**
     * Your friend link (ADR 0017): only the SHA-256 of its token, like every token here, and when
     * it was made. Null while you have no link; making a new one replaces the old.
     */
    friendLinkHash: text("friend_link_hash").unique(),
    friendLinkCreatedAt: timestamp("friend_link_created_at", { withTimezone: true }),

    // Staff (ADR 0009): appointed by a super admin. Super admins aren't stored; they come from
    // SUPER_ADMIN_GITHUB_IDS, which overrides this column.
    staffRole: text("staff_role", { enum: ["moderator", "admin"] }),

    ...timestamps,
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [
    check("users_staff_role_valid", sql`${t.staffRole} in ('moderator', 'admin')`),
    // Profiles (public) and staff routes find an account by name in any case.
    index("users_username_lower_idx").on(sql`lower(${t.username})`),
  ],
);

/** Browser login sessions. Only the SHA-256 of the cookie token is stored. */
export const authSessions = pgTable(
  "auth_sessions",
  {
    id: text("id").primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    ...timestamps,
  },
  (t) => [index("auth_sessions_user_idx").on(t.userId)],
);

/** Editor API keys. Only the SHA-256 is stored; the plaintext is shown once at creation. */
export const apiKeys = pgTable(
  "api_keys",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    keyHash: text("key_hash").notNull().unique(),
    /** First characters of the key, for display ("fy_ab12…"). */
    keyPrefix: text("key_prefix").notNull(),
    lastUsedAt: timestamp("last_used_at", { withTimezone: true }),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    ...timestamps,
  },
  (t) => [index("api_keys_user_idx").on(t.userId)],
);

/** One closed coding session. The id is generated by the client so retries are idempotent. */
export const codingSessions = pgTable(
  "coding_sessions",
  {
    id: uuid("id").primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    startedAt: timestamp("started_at", { withTimezone: true }).notNull(),
    endedAt: timestamp("ended_at", { withTimezone: true }).notNull(),
    durationSeconds: integer("duration_seconds").notNull(),
    language: text("language").notNull(),
    project: text("project"),
    editor: text("editor").notNull(),
    linesAdded: integer("lines_added").notNull().default(0),
    linesRemoved: integer("lines_removed").notNull().default(0),
    receivedAt: timestamp("received_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("coding_sessions_user_started_idx").on(t.userId, t.startedAt),
    index("coding_sessions_started_idx").on(t.startedAt),
    check("coding_sessions_duration_positive", sql`${t.durationSeconds} > 0`),
    check("coding_sessions_end_after_start", sql`${t.endedAt} > ${t.startedAt}`),
  ],
);

/**
 * Seconds coded per user, UTC day (of each session's start) and language: a rollup of
 * `coding_sessions` that keeps leaderboard queries fast as sessions pile up (ADR 0006).
 * Maintained by `ingestSessions` in the same transaction as the sessions themselves, so it always
 * equals the sum of `coding_sessions`; `rebuildDailyStats` recomputes it from scratch.
 */
export const dailyStats = pgTable(
  "daily_stats",
  {
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    day: date("day", { mode: "string" }).notNull(),
    language: text("language").notNull(),
    seconds: integer("seconds").notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.userId, t.day, t.language] }),
    index("daily_stats_day_idx").on(t.day),
  ],
);

/**
 * Every staff write (ADR 0009): who did what to whom, and the details (a role, a reason). The user
 * ids become null when either account is deleted, so the record stays but no longer says who: an
 * account deletion removes everything that identifies the user.
 */
export const adminActions = pgTable(
  "admin_actions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    actorId: uuid("actor_id").references(() => users.id, { onDelete: "set null" }),
    targetId: uuid("target_id").references(() => users.id, { onDelete: "set null" }),
    action: text("action").notNull(),
    details: jsonb("details").$type<Record<string, unknown>>().notNull().default({}),
    ...timestamps,
  },
  (t) => [index("admin_actions_created_idx").on(t.createdAt)],
);

/**
 * One row per badge tier a user has earned (ADR 0014). Rows are only ever added: a later rule
 * change never takes a badge away, and they go only with the account. `badge` is an id from the
 * shared catalogue (`BADGES`); Anniversary's tier is the year number. `seen_at` is set once the
 * web has celebrated the badge.
 */
export const userBadges = pgTable(
  "user_badges",
  {
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    badge: text("badge").notNull(),
    tier: integer("tier").notNull(),
    earnedAt: timestamp("earned_at", { withTimezone: true }).notNull(),
    seenAt: timestamp("seen_at", { withTimezone: true }),
  },
  (t) => [
    primaryKey({ columns: [t.userId, t.badge, t.tier] }),
    check("user_badges_tier_positive", sql`${t.tier} > 0`),
  ],
);

/**
 * Friendships and friend requests (ADR 0017), one row per pair: `user_a` is always the smaller id,
 * so a pair can't be stored twice. `requested_by` is whoever asked. A declined or cancelled request,
 * and a removed friend, deletes the row; both accounts' rows go with either account.
 */
export const friendships = pgTable(
  "friendships",
  {
    userA: uuid("user_a")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    userB: uuid("user_b")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    requestedBy: uuid("requested_by").notNull(),
    status: text("status", { enum: ["pending", "accepted"] }).notNull(),
    ...timestamps,
    acceptedAt: timestamp("accepted_at", { withTimezone: true }),
    /**
     * When the person who asked saw that it was accepted (ADR 0017), so the web says "ada accepted
     * your friend request" once. Null until then, and for requests still waiting.
     */
    acceptSeenAt: timestamp("accept_seen_at", { withTimezone: true }),
  },
  (t) => [
    primaryKey({ columns: [t.userA, t.userB] }),
    check("friendships_ordered", sql`${t.userA} < ${t.userB}`),
    check("friendships_requester", sql`${t.requestedBy} in (${t.userA}, ${t.userB})`),
    check("friendships_status_valid", sql`${t.status} in ('pending', 'accepted')`),
    check(
      "friendships_accepted_at",
      sql`(${t.status} = 'accepted') = (${t.acceptedAt} is not null)`,
    ),
    // The primary key finds a user's rows as `user_a`; this finds them as `user_b`.
    index("friendships_user_b_idx").on(t.userB),
  ],
);

/**
 * Who has blocked whom (ADR 0027). A block ends any friendship or request between the two and stops
 * the blocked person sending requests, by name or by link. They're told when they next act: their
 * requests answer `403 blocked_you` and the profile says so. Both sides' rows go with either
 * account.
 */
export const friendBlocks = pgTable(
  "friend_blocks",
  {
    blockerId: uuid("blocker_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    blockedId: uuid("blocked_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    ...timestamps,
  },
  (t) => [
    primaryKey({ columns: [t.blockerId, t.blockedId] }),
    check("friend_blocks_not_self", sql`${t.blockerId} <> ${t.blockedId}`),
    // The primary key finds whom you've blocked; this finds who has blocked you.
    index("friend_blocks_blocked_idx").on(t.blockedId),
  ],
);

export type User = typeof users.$inferSelect;
export type CodingSession = typeof codingSessions.$inferSelect;
