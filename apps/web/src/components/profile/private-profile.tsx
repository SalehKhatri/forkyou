"use client";

import type { FriendStatus, PrivateProfile } from "@forkyou/shared";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { privateProfileLine } from "@/lib/friends";
import { Ember } from "../ember";
import { FriendButton } from "../friends/friend-button";
import { Avatar, Card, Pill } from "../ui";

type Status = FriendStatus["status"] | "signed-out";

/**
 * The page a switched-off profile shows everyone but friends (ADR 0027): who they are, as the
 * board already shows them, that it's private, and Add friend. Nothing else: no ranks, time,
 * streak, badges or row. Laid out like the card a friend link opens when you can't see the
 * profile, so both look the same. Someone the owner blocked gets this page for any profile, with
 * no pill or button: Ember says they were blocked.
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
    // Friends see the whole profile (ADR 0017): fetch the page again and the server shows it.
    if (next === "friends") router.refresh();
  }
  return (
    <Card className="flex w-full flex-col items-center gap-4 p-7 text-center">
      <Avatar src={profile.avatarUrl} name={profile.username} size={80} />
      <div className="flex flex-col items-center gap-2">
        <h1 className="font-display text-3xl font-extrabold tracking-[-0.03em]">
          {profile.username}
        </h1>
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
