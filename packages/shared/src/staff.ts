import { STAFF_ROLES, type StaffRole } from "./constants.js";

/**
 * What each role may do (ADR 0009). Fixed in code on purpose: permissions aren't configurable, so
 * there's nothing to misconfigure or escalate. Each capability names the least trusted role that
 * has it; every more trusted role has it too.
 */
const CAPABILITIES = {
  /** Overview stats, the review queue and user lookup. */
  review: "moderator",
  /** Hide or show an account on the leaderboard. */
  moderate: "moderator",
  /** Revoke another user's API keys. */
  revokeKeys: "admin",
  /** Read the audit log. */
  readAudit: "admin",
  /** See the staff ranked at or below you (ADR 0013). */
  viewStaff: "moderator",
  /** Appoint or remove admins and moderators. */
  manageStaff: "super_admin",
} as const satisfies Record<string, StaffRole>;

export type Capability = keyof typeof CAPABILITIES;

const rank = (role: StaffRole | null) => (role === null ? -1 : STAFF_ROLES.indexOf(role));

export function can(role: StaffRole | null, capability: Capability): boolean {
  return rank(role) >= rank(CAPABILITIES[capability]);
}

/** Staff may only act on accounts ranked strictly below them, so never on themselves or peers. */
export function outranks(actor: StaffRole | null, target: StaffRole | null): boolean {
  return actor !== null && rank(actor) > rank(target);
}

/** Whether `viewer` sees `member` in the staff list: members ranked at or below them (ADR 0013). */
export function seesStaff(viewer: StaffRole | null, member: StaffRole): boolean {
  return viewer !== null && rank(member) <= rank(viewer);
}
