import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PublicProfile } from "@/components/profile/public-profile";
import { Notice } from "@/components/ui";
import { getMe, getPublicProfile } from "@/lib/api.server";

type Props = { params: Promise<{ username: string }> };

// Profiles stay out of search engines, so searching someone's name doesn't turn up their coding
// hours (ADR 0012). A shared link still works.
const robots: Metadata["robots"] = { index: false };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const profile = await getPublicProfile((await params).username);
  return { title: profile ? profile.username : "Not found", robots };
}

/**
 * Someone's public profile at `/u/<username>`, for anyone, signed in or not. A missing, switched
 * off or hidden profile is the same 404 as any page that doesn't exist.
 */
export default async function PublicProfilePage({ params }: Props) {
  const [profile, me] = await Promise.all([getPublicProfile((await params).username), getMe()]);
  if (!profile) notFound();
  const yours = me?.username.toLowerCase() === profile.username.toLowerCase();

  return (
    <div className="flex flex-col gap-5.5 pt-3">
      {yours && (
        <Notice title="This is your public profile">
          Everyone sees it like this.{" "}
          <Link href="/settings#privacy" className="font-semibold underline underline-offset-2">
            Turn it off in Settings
          </Link>
          .
        </Notice>
      )}
      <PublicProfile profile={profile} />
    </div>
  );
}
