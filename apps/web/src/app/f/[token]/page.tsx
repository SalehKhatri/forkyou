import { signInReturnSchema } from "@forkyou/shared";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { GitHubSignIn } from "@/components/auth/github-sign-in";
import { Ember } from "@/components/ember";
import { FriendLinkInvite } from "@/components/friends/friend-link-invite";
import { PublicProfile } from "@/components/profile/public-profile";
import { Card } from "@/components/ui";
import { getMe, getPublicProfile, resolveFriendLink } from "@/lib/api.server";
import { friendLinkLine } from "@/lib/friends";

type Props = { params: Promise<{ token: string }> };

// A friend link is meant for the person it was sent to, not for search engines.
export const metadata: Metadata = { title: "Friend link", robots: { index: false } };

/**
 * The page a friend link opens (`/f/<token>`, ADR 0017): whose link it is and a button to send them
 * a request, which reaches them even if their profile is off. When you may see their profile, it
 * follows, so you know who you're adding. Signed out, it asks you to sign in and brings you back
 * here. An unknown, replaced or turned-off link gets the "doesn't work any more" page
 * (`not-found.tsx`), still a 404. One whose owner blocked you shows the card saying so (ADR 0027).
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
  // Their profile, if you may see it: public, or switched off and you're already friends. The API
  // decides; otherwise only the card, so a link never shows a stranger more than a profile would.
  const profile = await getPublicProfile(owner.username);

  if (profile) {
    return (
      <div className="flex flex-col gap-5.5 pt-3">
        {/* Tinted, not another white card, so it reads as the invite rather than a notice. */}
        <div className="rounded-card border border-accent/40 bg-accent-soft px-6.5 py-5">
          <FriendLinkInvite owner={owner} token={token} layout="banner" />
        </div>
        <PublicProfile profile={profile} action={null} />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-md pt-10">
      <Card className="p-7">
        <FriendLinkInvite owner={owner} token={token} />
      </Card>
    </div>
  );
}
