import { type SQL, sql } from "drizzle-orm";
import { users } from "./schema.js";

/**
 * Matches a username the way GitHub does: ignoring case, so staff typing "Rook" find "rook".
 * GitHub keeps usernames unique regardless of case, so this matches at most one account.
 */
export function usernameIs(username: string): SQL {
  return sql`lower(${users.username}) = lower(${username})`;
}

/** Escapes `%`, `_` and `\` so a search for "a_b" means that text, not a pattern. */
export function likeEscape(text: string): string {
  return text.replace(/[\\%_]/g, (c) => `\\${c}`);
}
