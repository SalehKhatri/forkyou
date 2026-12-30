"use client";

// A switched-off profile, as everyone but friends sees it (ADR 0030).

import type { FriendStatus, PrivateProfile } from "@forkyou/shared";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { privateProfileLine } from "@/lib/friends";
import { Ember } from "../ember";
import { FriendButton } from "../friends/friend-button";
import { Avatar, Card, Pill } from "../ui";
import { ProfileName } from "./profile-name";

type Status = FriendStatus["status"] | "signed-out";

/**
 * Only what the board already shows, a Private pill and Add friend. Someone the owner blocked gets
 * no pill or button; a staff-hidden account's friend "isn't available" and Remove or Block.
 */
export function PrivateProfileCard({
  profile,
  initial,
}: {
  profile: PrivateProfile;
  /**
   * Where you stand with them: `self` on your own page, `signed-out` with nobody to ask as, null
   * if it didn't load (no button then, as on a public profile).
   */
  initial: Status | null;
}) {
  const [status, setStatus] = useState<Status | null>(profile.blockedYou ? "blocked_you" : initial);
  const router = useRouter();
  function onChange(next: Status) {
    setStatus(next);
    // Friends see the whole profile: fetch the page again and the server shows it.
    if (next === "friends") router.refresh();
  }
  if (profile.unavailable) {
    return (
      <Card className="flex w-full flex-col items-center gap-4 p-7 text-center">
        <Avatar src={profile.avatarUrl} name={profile.username} size={80} />
        <div className="flex flex-col items-center gap-2">
          <h1 className="font-display text-3xl font-extrabold tracking-[-0.03em]">
            {profile.username}
          </h1>
          <p className="m-0 text-[15px] text-balance text-muted">
            This profile isn't available right now.
          </p>
        </div>
        {/* Nobody can ask them while they're hidden, so no Add friend after Remove. */}
        <FriendButton
          username={profile.username}
          initial="friends"
          returnTo={`/u/${profile.username}`}
          askable={false}
          centered
        />
      </Card>
    );
  }
  return (
    <Card className="flex w-full flex-col items-center gap-4 p-7 text-center">
      <Avatar src={profile.avatarUrl} name={profile.username} size={80} />
      <div className="flex flex-col items-center gap-2">
        <ProfileName
          username={profile.username}
          displayName={profile.displayName}
          className="font-display text-3xl font-extrabold tracking-[-0.03em] [overflow-wrap:anywhere]"
        />
        {status !== "blocked_you" && <Pill>Private profile</Pill>}
      </div>
      {status !== null && status !== "self" && (
        <FriendButton
          username={profile.username}
          initial={status}
          returnTo={`/u/${profile.username}`}
          onChange={onChange}
        />
      )}
      {/* On your own page the notice above says it all, so Ember stays out of it. Her bubble
          reads left-aligned, as everywhere else, though the card is centred. */}
      {status !== "self" && (
        <Ember
          size={64}
          label="Ember"
          lines={[privateProfileLine(profile.username, status ?? "none")]}
          className="pt-2 text-left text-balance"
        />
      )}
    </Card>
  );
}
