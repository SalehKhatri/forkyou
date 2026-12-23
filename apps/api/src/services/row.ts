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
import { bestTiersEarned } from "./badges.js";

/** Row styles, titles and pins (ADR 0026). */

/**
 * `saved` means the choice is already on their row: hiding moment badges keeps it without showing
 * it, so saving it again isn't choosing it.
 */
function unlockRefusal(
  unlock: Unlock | null,
  what: string,
  earned: Map<BadgeId, number>,
  showMomentBadges: boolean,
  saved: boolean,
): AppError | null {
  if (!meets(unlock, Object.fromEntries(earned))) {
    const badge = unlock ? BADGES[unlock.badge].name : "";
    const tier = unlock && unlock.tier > 1 ? ` (tier ${unlock.tier})` : "";
    return new AppError(400, "locked", `Earn ${badge}${tier} to use ${what}`);
  }
  if (isMomentUnlock(unlock) && !showMomentBadges && !saved) {
    return new AppError(
      400,
      "moment_badges_hidden",
      `Turn on “Show my moment badges” to use ${what}: it comes from a moment badge`,
    );
  }
  return null;
}

/**
 * Only what the user earned, and nothing newly chosen from a moment badge while those are private
 * (one already on the row may be saved again). All of the patch or none of it.
 */
export async function saveRow(db: Db, user: User, patch: RowUpdate): Promise<User> {
  const earned = await bestTiersEarned(db, user.id);
  const checks: [Unlock | null, string, boolean][] = [];
  if (patch.style)
    checks.push([
      ROW_STYLES[patch.style].unlock,
      `the ${ROW_STYLES[patch.style].name} style`,
      patch.style === user.rowStyle,
    ]);
  if (patch.title)
    checks.push([
      TITLES[patch.title].unlock,
      `the title “${TITLES[patch.title].label}”`,
      patch.title === user.title,
    ]);
  for (const badge of patch.pinnedBadges ?? []) {
    checks.push([
      { badge, tier: 1 },
      `${BADGES[badge].name} as a pin`,
      user.pinnedBadges.includes(badge),
    ]);
  }
  for (const [unlock, what, saved] of checks) {
    const error = unlockRefusal(unlock, what, earned, user.showMomentBadges, saved);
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
