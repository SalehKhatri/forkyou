"use client";

import Link from "next/link";
import { useState } from "react";
import { FriendGroups, type FriendPeople } from "./friend-groups";

/** The Friends page's lists (ADR 0028, decision 16). It keeps them, so every change shows at once. */
export function FriendsPanel({ initial }: { initial: FriendPeople }) {
  const [people, setPeople] = useState(initial);
  const [shownFrom, setShownFrom] = useState(initial);
  if (initial !== shownFrom) {
    // Fresh server data: adopt it during render, so there's no frame showing the old lists.
    setShownFrom(initial);
    setPeople(initial);
  }
  return (
    <>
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
    </>
  );
}
