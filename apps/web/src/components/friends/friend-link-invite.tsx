"use client";

import type { FriendLinkOwner } from "@forkyou/shared";
import Link from "next/link";
import { useState } from "react";
import { friendLinkLine } from "@/lib/friends";
import { Ember } from "../ember";
import { Avatar } from "../ui";
import { FriendButton } from "./friend-button";

/**
 * The signed-in half of the page a friend link opens: whose link it is, where you stand with them
 * (updated as you act), and the button for the next step.
 *
 * - `card`: a centred card with their avatar and name, and Ember saying where you stand, when
 *   that's all you may see of them.
 * - `banner`: a strip above their profile, which already shows who they are and has Ember, so
 *   where you stand is a plain line.
 */
export function FriendLinkInvite({
  owner,
  token,
  layout = "card",
}: {
  owner: FriendLinkOwner;
  token: string;
  layout?: "card" | "banner";
}) {
  const [status, setStatus] = useState(owner.status);
  const action =
    status === "self" ? (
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
    );
  const line = friendLinkLine(owner.username, status);

  if (layout === "banner") {
    return (
      // Their profile below has Ember already, so here her line is plain text: one Ember a screen.
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <p role="status" className="m-0 font-display text-lg font-bold tracking-[-0.01em]">
          {line.text}
        </p>
        {action}
      </div>
    );
  }
  return (
    <div className="flex flex-col items-center gap-4 text-center">
      <Avatar src={owner.avatarUrl} name={owner.username} size={80} />
      <h1 className="font-display text-3xl font-extrabold tracking-[-0.03em]">{owner.username}</h1>
      {action}
      {/* Left-aligned, as every bubble is, though the card is centred. */}
      <Ember size={64} label="Ember" lines={[line]} className="pt-2 text-left text-balance" />
    </div>
  );
}
