import { z } from "zod";

/**
 * Where sign-in may send you back to (`/api/auth/github?next=…`): a profile (`/u/<username>`),
 * the friends board (`/leaderboard?range=week&board=friends`), your profile (`/dashboard`),
 * Settings or Friends. Only these exact shapes, so `next` can't send people to another site.
 */
export const signInReturnSchema = z
  .string()
  .regex(
    /^\/(?:u\/[A-Za-z0-9-]{1,39}|leaderboard\?range=(?:day|week|month)&board=friends|dashboard|settings|friends)$/,
  );

/** Where signing in takes you when no page sent you there (`signInReturnSchema`). */
export const SIGN_IN_HOME = "/leaderboard";

/** `GET /auth/github?prompt=`: only `select_account`, which asks GitHub for its account picker. */
export const signInPromptSchema = z.literal("select_account");
