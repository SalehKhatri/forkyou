import { z } from "zod";
import { EDITORS, LIMITS } from "../constants.js";

/** One closed coding session, as sent by an editor extension. */
export const sessionInputSchema = z.object({
  /** Client-generated UUID. Makes retries idempotent. */
  id: z.uuid(),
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
