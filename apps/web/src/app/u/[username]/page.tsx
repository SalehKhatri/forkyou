import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { FriendButton } from "@/components/friends/friend-button";
import { PrivateProfileCard } from "@/components/profile/private-profile";
import { PublicProfile } from "@/components/profile/public-profile";
import { Notice } from "@/components/ui";
import { getFriendStatus, getMe, getPrivateProfile, getPublicProfile } from "@/lib/api.server";

type Props = { params: Promise<{ username: string }> };

// Profiles stay out of search engines, so searching someone's name doesn't turn up their coding
// hours (ADR 0027). A shared link still works.
const robots: Metadata["robots"] = { index: false };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { username } = await params;
  const profile = (await getPublicProfile(username)) ?? (await getPrivateProfile(username));
  return { title: profile ? profile.username : "Not found", robots };
}

/**
 * Someone's public profile at `/u/<username>`, for anyone, signed in or not, with Add friend
 * (ADR 0027). A friend also sees a switched-off profile; anyone else sees its private page, with
 * only the name and avatar. Someone the owner blocked sees that page for any profile, saying so.
 * A missing account and one hidden by staff get the same 404 as any page that doesn't exist.
 */
export default async function PublicProfilePage({ params }: Props) {
  const { username } = await params;
  // All three at once; signed out, the friend status answers 401 and is ignored.
  const [profile, me, friendStatus] = await Promise.all([
    getPublicProfile(username),
    getMe(),
    getFriendStatus(username),
  ]);
  const status = me ? friendStatus : "signed-out";
  if (!profile) {
    const page = await getPrivateProfile(username);
    if (!page) notFound();
    const yours = me?.username.toLowerCase() === page.username.toLowerCase();
    // One column as wide as the card, its notice sharing the card's edges; placed like the card a
    // friend link opens.
    return (
      <div className={`mx-auto flex w-full max-w-md flex-col gap-5.5 ${yours ? "pt-3" : "pt-10"}`}>
        {yours && (
          <Notice title="This is your private profile">
            Everyone but your friends sees only this.{" "}
            <Link
              href="/settings#privacy"
              className="rounded font-semibold underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              Make it public in Settings
            </Link>
            .
          </Notice>
        )}
        <PrivateProfileCard profile={page} initial={yours ? "self" : status} />
      </div>
    );
  }
  const yours = me?.username.toLowerCase() === profile.username.toLowerCase();

  return (
    <div className="flex flex-col gap-5.5 pt-3">
      {yours && (
        <Notice title="This is your public profile">
          Everyone sees it like this.{" "}
          <Link
            href="/settings#privacy"
            className="rounded font-semibold underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            Turn it off in Settings
          </Link>
          .
        </Notice>
      )}
      <PublicProfile
        profile={profile}
        action={
          status && !yours ? (
            <FriendButton
              username={profile.username}
              initial={status}
              returnTo={`/u/${profile.username}`}
            />
          ) : null
        }
      />
    </div>
  );
}
