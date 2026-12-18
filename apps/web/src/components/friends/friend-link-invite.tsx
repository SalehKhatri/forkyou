"use client";

import type { FriendLinkOwner } from "@forkyou/shared";
import Link from "next/link";
import { useState } from "react";
import { friendLinkLine } from "@/lib/friends";
import { Ember } from "../ember";
import { Avatar } from "../ui";
import { FriendButton } from "./friend-button";

/**
 * The signed-in half of the page a friend link opens: whose link it is, Ember saying where you
 * stand with them (updated as you act), and the button for the next step.
 */
export function FriendLinkInvite({ owner, token }: { owner: FriendLinkOwner; token: string }) {
  const [status, setStatus] = useState(owner.status);
  return (
    <div className="flex flex-col items-center gap-4 text-center">
      <Avatar src={owner.avatarUrl} name={owner.username} size={80} />
      <h1 className="font-display text-3xl font-extrabold tracking-[-0.03em]">{owner.username}</h1>
      {status === "self" ? (
        <Link
          href="/settings#friends"
          className="font-semibold text-accent underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        >
          Manage it in Settings
        </Link>
      ) : (
        <FriendButton
          username={owner.username}
          initial={status}
          token={token}
          returnTo={`/f/${token}`}
          onChange={setStatus}
        />
      )}
      <Ember
        size={64}
        label="Ember"
        lines={[friendLinkLine(owner.username, status)]}
        className="pt-2 text-balance"
      />
    </div>
  );
}
