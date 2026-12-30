import { z } from "zod";
import { APPOINTABLE_STAFF_ROLES, STAFF_ROLES } from "../constants.js";
import { publicProfileSchema, statsQuerySchema, statsResponseSchema } from "./stats.js";
import { HEARD_FROM } from "./welcome.js";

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
  /** Also show the reason on the user's dashboard. It's in their export either way. */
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

/** GET /v1/staff/audit: newest first; pass `next` back as `before` (opaque) for the next page. */
export const auditQuerySchema = z.object({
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
 * What staff see when reviewing an account. Never project names, API keys or tokens:
 * `stats.projects` is always empty.
 */
export const staffUserSchema = z.object({
  username: z.string(),
  name: z.string().nullable(),
  displayName: z.string().nullable().optional(),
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
  /** As their public profile counts it: in their own time zone, which `stats.streak` isn't. */
  streak: z.number().int().optional(),
  /** As their public profile shows them: moment badges, and a row's moment parts, only while shown. */
  badges: publicProfileSchema.shape.badges.optional(),
  row: publicProfileSchema.shape.row.optional(),
});
export type StaffUser = z.infer<typeof staffUserSchema>;

/**
 * GET /v1/staff/overview: the whole service at a glance. Days are UTC calendar days, because the
 * numbers come from the `daily_stats` rollup. Up to about 6 minutes old: the API refreshes it in
 * the background once it's a minute old.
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

/** Why an account is in the review queue. A flag only asks for a human to look. */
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

/** `DELETE /v1/staff/users/:username/display-name`: clear someone's display name, saying why. */
export const displayNameResetSchema = z.object({ reason: z.string().trim().min(1).max(500) });
export type DisplayNameReset = z.infer<typeof displayNameResetSchema>;

/**
 * `GET /v1/staff/signup-sources`: where people heard about ForkYou, per finished month, newest
 * first. Counts are rounded down to a multiple of 5, and one under 5 is null (ADR 0032).
 */
export const signupSourcesSchema = z.object({
  months: z.array(
    z.object({
      month: z.string().regex(/^\d{4}-\d{2}$/),
      counts: z.partialRecord(z.enum(HEARD_FROM), z.number().int().nullable()),
    }),
  ),
});
export type SignupSources = z.infer<typeof signupSourcesSchema>;
