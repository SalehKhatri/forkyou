import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { FriendsPanel } from "@/components/friends/friends-panel";
import { Notice } from "@/components/ui";
import { getFriends, getMe } from "@/lib/api.server";

export const metadata: Metadata = { title: "Friends" };

/** Your friends, requests, blocks and profile link (ADR 0030, decision 16). */
export default async function FriendsPage() {
  const me = await getMe();
  if (!me) redirect("/login?next=/friends");
  const friends = await getFriends().catch(() => null);

  return (
    <div className="flex flex-col gap-5.5 pt-3">
      <h1 className="font-display text-5xl leading-none font-extrabold tracking-[-0.04em]">
        Friends<span className="font-serif font-normal text-accent italic">.</span>
      </h1>
      {friends ? (
        <FriendsPanel initial={friends} username={me.username} hidden={me.leaderboardHidden} />
      ) : (
        <Notice tone="danger" role="alert">
          Your friends didn't load. Try again in a moment.
        </Notice>
      )}
    </div>
  );
}
