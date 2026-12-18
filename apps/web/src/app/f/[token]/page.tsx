import { signInReturnSchema } from "@forkyou/shared";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { GitHubSignIn } from "@/components/auth/github-sign-in";
import { Ember } from "@/components/ember";
import { FriendLinkInvite } from "@/components/friends/friend-link-invite";
import { Card } from "@/components/ui";
import { getMe, resolveFriendLink } from "@/lib/api.server";
import { friendLinkLine } from "@/lib/friends";

type Props = { params: Promise<{ token: string }> };

// A friend link is meant for the person it was sent to, not for search engines.
export const metadata: Metadata = { title: "Friend link", robots: { index: false } };

/**
 * The page a friend link opens (`/f/<token>`, ADR 0017): whose link it is and a button to send them
 * a request, which reaches them even if their profile is off. Signed out, it asks you to sign in
 * and brings you back here. An unknown or replaced link, and one whose owner blocked you, is the
 * same 404 as any page that doesn't exist.
 */
export default async function FriendLinkPage({ params }: Props) {
  const { token } = await params;
  const here = `/f/${token}`;
  if (!signInReturnSchema.safeParse(here).success) notFound();
  const me = await getMe();

  if (!me) {
    return (
      <div className="mx-auto max-w-md pt-10">
        <Card className="flex flex-col items-center gap-4 p-7 text-center">
          <Ember size={72} label="Ember" lines={[friendLinkLine(null, "none")]} />
          <h1 className="font-display text-2xl font-extrabold tracking-[-0.02em]">
            Someone wants to race you
          </h1>
          <GitHubSignIn next={here} />
        </Card>
      </div>
    );
  }

  const owner = await resolveFriendLink(token);
  if (!owner) notFound();

  return (
    <div className="mx-auto max-w-md pt-10">
      <Card className="p-7">
        <FriendLinkInvite owner={owner} token={token} />
      </Card>
    </div>
  );
}
