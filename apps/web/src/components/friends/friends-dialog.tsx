"use client";

import Link from "next/link";
import { useState } from "react";
import { Dialog, Pill } from "../ui";
import { FriendGroups, type FriendPeople } from "./friend-groups";

const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;

/**
 * "3 friends" in your profile's header, opening your requests and friends (ADR 0017). Requests
 * waiting for you show as a win-coloured count on the button, so you see them without opening it.
 * The lists live here, not in the dialog, so the count follows every change and reopening shows
 * the latest. Your friend link and the people you blocked stay in Settings.
 */
export function FriendsDialog({ initial }: { initial: FriendPeople }) {
  const [people, setPeople] = useState(initial);
  const friends = people.friends.length;
  const asking = people.incoming.length;

  return (
    <Dialog
      title="Friends"
      trigger={
        <button
          type="button"
          aria-label={
            asking > 0
              ? `${plural(friends, "friend")}, ${plural(asking, "request")} for you`
              : plural(friends, "friend")
          }
          className="relative inline-flex cursor-pointer items-center gap-1.5 rounded-lg after:absolute after:-inset-x-1.5 after:-inset-y-2.5 after:content-[''] font-semibold text-fg underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        >
          {plural(friends, "friend")}
          {asking > 0 && (
            <Pill tone="win" className="h-5! min-w-5 justify-center px-1.5! tabular-nums">
              {asking}
            </Pill>
          )}
        </button>
      }
    >
      <FriendGroups
        people={people}
        setPeople={setPeople}
        groups={["incoming", "outgoing", "friends"]}
        label="Your requests and friends"
        empty={
          <p className="m-0 text-[15px] text-muted">
            No friends yet. Send someone your friend link, or press Add friend on their profile.
          </p>
        }
      />
      <p className="m-0 text-sm text-muted">
        Your friend link and the people you blocked are in{" "}
        <Link
          href="/settings#friends"
          className="font-semibold text-fg underline underline-offset-2 hover:text-accent"
        >
          Settings
        </Link>
        .
      </p>
    </Dialog>
  );
}
