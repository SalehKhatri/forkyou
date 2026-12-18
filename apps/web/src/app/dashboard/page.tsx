import type { LeaderboardEntry } from "@forkyou/shared";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { HiddenNotice } from "@/components/hidden-notice";
import { Profile } from "@/components/profile/profile";
import { ButtonLink, Notice } from "@/components/ui";
import { getApiKeys, getFriends, getLeaderboard, getMe } from "@/lib/api.server";
import { findRank } from "@/lib/profile";

export const metadata: Metadata = { title: "Profile" };

/** This week's board, or empty if it didn't load: the profile still works without it. */
async function weekBoard(): Promise<LeaderboardEntry[]> {
  try {
    return (await getLeaderboard("week")).entries;
  } catch {
    return [];
  }
}

export default async function ProfilePage() {
  const me = await getMe();
  if (!me) redirect("/login");
  const [keys, board, friends] = await Promise.all([
    getApiKeys(),
    weekBoard(),
    // Without them the header just leaves out "3 friends"; the profile still works.
    getFriends().catch(() => null),
  ]);
  // Hidden accounts aren't on the board; keep them off it here too.
  const rank = me.leaderboardHidden ? null : findRank(board, me.username);
  const entry = rank ? (board.find((e) => e.username === me.username) ?? null) : null;

  return (
    <div className="flex flex-col gap-5.5 pt-3">
      {me.leaderboardHidden && <HiddenNotice reason={me.leaderboardHiddenReason} />}
      {keys.length === 0 && (
        <Notice title="Connect your editor">
          <span className="flex flex-wrap items-center justify-between gap-3">
            Create an API key, then paste it into the ForkYou extension to start tracking.
            <ButtonLink href="/settings#editor" variant="primary" size="sm">
              Create API key
            </ButtonLink>
          </span>
        </Notice>
      )}
      <Profile me={me} rank={rank} entry={entry} board={board} friends={friends} />
    </div>
  );
}
