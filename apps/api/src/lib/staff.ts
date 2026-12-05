import type { StaffRole } from "@forkyou/shared";
import type { User } from "../db/schema.js";
import type { Env } from "../env.js";

/**
 * A user's effective role. Super admins come only from SUPER_ADMIN_GITHUB_IDS, which overrides
 * whatever is stored, so the app and the database can neither grant nor remove it.
 */
export function staffRoleOf(
  user: Pick<User, "githubId" | "staffRole">,
  env: Env,
): StaffRole | null {
  if (env.SUPER_ADMIN_GITHUB_IDS.includes(user.githubId)) return "super_admin";
  return user.staffRole;
}

// The capability table lives in packages/shared, so the web app shows exactly what the API allows.
export { type Capability, can, outranks, seesStaff } from "@forkyou/shared";
