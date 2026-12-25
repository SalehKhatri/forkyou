import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { FriendsPanel } from "@/components/friends/friends-panel";
import { Card, Notice } from "@/components/ui";
import { getFriends, getMe } from "@/lib/api.server";

export const metadata: Metadata = { title: "Friends" };

/** Your friends and requests (ADR 0028, decision 16); Settings keeps your link and blocks. */
export default async function FriendsPage() {
  const me = await getMe();
  if (!me) redirect("/login?next=/friends");
  const friends = await getFriends().catch(() => null);

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-5.5 pt-3">
      <h1 className="font-display text-[clamp(30px,6vw,40px)] leading-tight font-extrabold tracking-[-0.03em]">
        Friends
      </h1>
      <Card className="flex flex-col gap-4">
        {friends ? (
          <FriendsPanel initial={friends} />
        ) : (
          <Notice tone="danger" role="alert">
            Your friends didn't load. Try again in a moment.
          </Notice>
        )}
      </Card>
    </div>
  );
}
