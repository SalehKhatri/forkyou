import {
  BADGES,
  type BadgeId,
  isMomentUnlock,
  meets,
  ROW_STYLES,
  type RowUpdate,
  TITLES,
  type Unlock,
} from "@forkyou/shared";
import { eq } from "drizzle-orm";
import type { Db } from "../db/client.js";
import { type User, users } from "../db/schema.js";
import { AppError, notFound } from "../lib/errors.js";
import { earnedSoFar } from "./badges.js";

/** Why an unlock isn't available to this user, or null if it is. */
function blocked(
  unlock: Unlock | null,
  what: string,
  earned: Map<BadgeId, number>,
  showMomentBadges: boolean,
): AppError | null {
  if (!meets(unlock, Object.fromEntries(earned))) {
    const badge = unlock ? BADGES[unlock.badge].name : "";
    const tier = unlock && unlock.tier > 1 ? ` (tier ${unlock.tier})` : "";
    return new AppError(400, "locked", `Earn ${badge}${tier} to use ${what}`);
  }
  if (isMomentUnlock(unlock) && !showMomentBadges) {
    return new AppError(
      400,
      "moment_badges_hidden",
      `Turn on “Show my moment badges” to use ${what}: it comes from a moment badge`,
    );
  }
  return null;
}

/**
 * Saves the parts of a user's row in `patch` (ADR 0015).
 *
 * Guarantees: every style, title and pin is one the user has earned, and nothing that comes from
 * a moment badge is chosen while they keep those private. Either the whole patch is saved or none
 * of it (`400 locked` or `400 moment_badges_hidden`). Ranking is never touched.
 */
export async function saveRow(db: Db, user: User, patch: RowUpdate): Promise<User> {
  const earned = await earnedSoFar(db, user.id);
  const checks: [Unlock | null, string][] = [];
  if (patch.style)
    checks.push([ROW_STYLES[patch.style].unlock, `the ${ROW_STYLES[patch.style].name} style`]);
  if (patch.title)
    checks.push([TITLES[patch.title].unlock, `the title “${TITLES[patch.title].label}”`]);
  for (const badge of patch.pinnedBadges ?? []) {
    checks.push([{ badge, tier: 1 }, `${BADGES[badge].name} as a pin`]);
  }
  for (const [unlock, what] of checks) {
    const error = blocked(unlock, what, earned, user.showMomentBadges);
    if (error) throw error;
  }

  const [updated] = await db
    .update(users)
    .set({
      ...(patch.style !== undefined && { rowStyle: patch.style }),
      ...(patch.title !== undefined && { title: patch.title }),
      ...(patch.pinnedBadges !== undefined && { pinnedBadges: patch.pinnedBadges }),
    })
    .where(eq(users.id, user.id))
    .returning();
  if (!updated) throw notFound("User");
  return updated;
}
