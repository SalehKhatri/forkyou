import { z } from "zod";
import { EDITORS, STAFF_ROLES } from "../constants.js";
import { MAX_PINNED_BADGES } from "../row-styles.js";
import { badgeId, rowStyle, titleId } from "./common.js";
import { displayNameSchema } from "./welcome.js";

// ---------------------------------------------------------------- me

export const meResponseSchema = z.object({
  id: z.uuid(),
  username: z.string(),
  name: z.string().nullable(),
  /** The name you chose to show beside your username, or null. */
  displayName: z.string().nullable().default(null),
  /** You've seen the welcome step. Missing, from an older server, means yes. */
  welcomed: z.boolean().default(true),
  avatarUrl: z.string().nullable(),
  showPresence: z.boolean(),
  showLanguage: z.boolean(),
  /** Staff hid this account from the leaderboard. Its stats are unaffected. */
  leaderboardHidden: z.boolean().default(false),
  /** Why, if staff chose to show it; otherwise null. The data export always includes it. */
  leaderboardHiddenReason: z.string().nullable().default(null),
  /** The signed-in user's own staff role, or null. Never returned for anyone else. */
  staffRole: z.enum(STAFF_ROLES).nullable().default(null),
  /** Show your moment badges (Night owl, Early bird, Weekend warrior, Marathon) to others. */
  showMomentBadges: z.boolean().default(false),
  /** Your public profile at `/u/<username>` is on. Missing, from an older server, means on. */
  profilePublic: z.boolean().default(true),
  /**
   * The language your editor last reported, shown in "Coding right now" while `showLanguage` is on.
   * Only ever your own.
   */
  presenceLanguage: z.string().nullable().default(null),
  /**
   * Your row on the board as you chose it. Others may see less: anything from a moment badge is
   * left out while `showMomentBadges` is off.
   */
  row: z
    .object({
      style: rowStyle,
      title: titleId.nullable(),
      pinnedBadges: z.array(badgeId).max(MAX_PINNED_BADGES),
    })
    .default({ style: "plain", title: null, pinnedBadges: [] }),
  /**
   * The time zone saved for your badges, from the last stats request that sent one, or null until
   * then. Only ever your own: the profile draws your first week in it on the server.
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
  /** Your display name; null clears it. */
  displayName: displayNameSchema.nullable().optional(),
});
export type SettingsUpdate = z.input<typeof settingsUpdateSchema>;

/**
 * Body of `PATCH /v1/me/row`: any of the three, each one you've unlocked. `title: null` removes
 * the title; `pinnedBadges: []` unpins everything.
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

// ---------------------------------------------------------------- badges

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

/** Body of `DELETE /v1/me`: the username typed again, so no account is deleted by accident. */
export const accountDeleteSchema = z.object({ confirm: z.string() });
export type AccountDelete = z.input<typeof accountDeleteSchema>;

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

/**
 * `GET /v1/me/export`: everything ForkYou stores about the signed-in user. Unlike the rule above,
 * `user.timeZone` and `badges` are required, so an export from before they existed won't parse.
 */
export const accountExportSchema = z.object({
  exportedAt: z.iso.datetime(),
  user: meResponseSchema.extend({
    githubId: z.number().int(),
    lastSeenAt: z.iso.datetime().nullable(),
    presenceEditor: z.string().nullable(),
    /** The time zone saved from your latest stats request, or null until then. */
    timeZone: z.string().nullable(),
    /** Always null: friend links are gone (ADR 0030). Kept for clients that still read it. */
    friendLinkCreatedAt: z.iso.datetime().nullable().default(null),
    /** When you finished the welcome step, saved or skipped, or null. */
    welcomedAt: z.iso.datetime().nullable().default(null),
  }),
  /** Every badge tier you've earned, oldest first. */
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
  friends: z
    .array(
      z.object({
        username: z.string(),
        status: z.enum(["friends", "incoming", "outgoing"]),
        since: z.iso.datetime(),
      }),
    )
    .default([]),
  blocked: z.array(z.object({ username: z.string(), since: z.iso.datetime() })).default([]),
});
export type AccountExport = z.infer<typeof accountExportSchema>;
