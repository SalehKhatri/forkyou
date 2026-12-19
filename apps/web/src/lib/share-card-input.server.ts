import "server-only";
import type { MeResponse } from "@forkyou/shared";
import { getLeaderboard, getMe, getMyStats } from "@/lib/api.server";
import type { CardInput } from "@/lib/share-cards";

/** A zone the browser can name, or null; Intl rejects anything else. Missing means UTC. */
export function timeZone(value: string | null): string | null {
  if (!value) return "UTC";
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: value });
    return value;
  } catch {
    return null;
  }
}

/**
 * What the signed-in user's share cards are made from (ADR 0010): their stats in `tz`, the year
 * when the Longest day card needs it, and their entry on this week's board. Both `/share/card` and
 * `/share/card/options` read it here, from the same cached fetches, so what the dialog offers is
 * what the image draws. Or the error response to send: 401 signed out, 502 if the stats didn't
 * load.
 */
export async function cardInputFor(
  tz: string,
  { year }: { year: boolean },
): Promise<{ me: MeResponse; input: CardInput } | { error: Response }> {
  const me = await getMe();
  if (!me) {
    return {
      error: Response.json(
        { error: { code: "unauthorized", message: "Sign in to make a card" } },
        { status: 401 },
      ),
    };
  }
  const [week, yearStats, board] = await Promise.all([
    getMyStats("7d", tz),
    // Only its longest day is used; the streak comes from the week.
    year ? getMyStats("365d", tz, { streak: false }) : Promise.resolve(null),
    getLeaderboard("week").catch(() => ({ entries: [] })),
  ]);
  if (!week) {
    return {
      error: Response.json(
        { error: { code: "unavailable", message: "Your stats didn't load" } },
        { status: 502 },
      ),
    };
  }
  // Hidden accounts aren't on the board, so they get no Rank card (ADR 0010).
  const entry = me.leaderboardHidden
    ? null
    : (board.entries.find((e) => e.username === me.username) ?? null);
  return { me, input: { week, year: yearStats ?? undefined, entry } };
}
