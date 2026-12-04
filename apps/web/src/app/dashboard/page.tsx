import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Profile } from "@/components/profile/profile";
import { ButtonLink, Notice } from "@/components/ui";
import { getApiKeys, getLeaderboard, getMe } from "@/lib/api.server";
import { findRank, type Rank } from "@/lib/profile";

export const metadata: Metadata = { title: "Profile" };

/** Your place this week, or null if you're hidden, off the top 100, or the board didn't load. */
async function weekRank(username: string, hidden: boolean): Promise<Rank | null> {
  if (hidden) return null;
  try {
    return findRank((await getLeaderboard("week")).entries, username);
  } catch {
    return null;
  }
}

export default async function ProfilePage() {
  const me = await getMe();
  if (!me) redirect("/login");
  const [keys, rank] = await Promise.all([
    getApiKeys(),
    weekRank(me.username, me.leaderboardHidden),
  ]);

  return (
    <div className="flex flex-col gap-5.5 pt-3">
      {me.leaderboardHidden && (
        <Notice title="You're hidden from the leaderboard.">
          Your activity looked unusual, so your account isn't shown on the public leaderboard. Your
          stats below are unaffected and keep updating. If you think this is a mistake, email{" "}
          <a className="underline underline-offset-2" href="mailto:saleh@forkyou.dev">
            saleh@forkyou.dev
          </a>
          .
          {me.leaderboardHiddenReason && (
            <span className="mt-1 block">
              <strong className="font-semibold">Reason:</strong> {me.leaderboardHiddenReason}
            </span>
          )}
        </Notice>
      )}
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
      <Profile me={me} rank={rank} />
    </div>
  );
}
