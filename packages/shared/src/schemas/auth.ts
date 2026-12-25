import { z } from "zod";

/**
 * Where sign-in may send you back to (`/api/auth/github?next=…`): a friend link's page
 * (`/f/<token>`), a profile (`/u/<username>`), the friends board
 * (`/leaderboard?range=week&board=friends`), your profile (`/dashboard`), Settings or Friends, so a page
 * that sent you to sign in isn't lost. Only these exact shapes, never anything else, so `next`
 * can't be used to send people to another site.
 */
export const signInReturnSchema = z
  .string()
  .regex(
    /^\/(?:f\/[A-Za-z0-9_-]{20,100}|u\/[A-Za-z0-9-]{1,39}|leaderboard\?range=(?:day|week|month)&board=friends|dashboard|settings|friends)$/,
  );

/** Where signing in takes you when no page sent you there (`signInReturnSchema`). */
export const SIGN_IN_HOME = "/leaderboard";

/** `GET /auth/github?prompt=`: only `select_account`, which asks GitHub for its account picker. */
export const signInPromptSchema = z.literal("select_account");
