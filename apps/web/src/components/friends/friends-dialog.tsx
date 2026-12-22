"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { Dialog, Pill } from "../ui";
import { FriendGroups, type FriendPeople } from "./friend-groups";

const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;

/**
 * "3 friends" in your profile's header (ADR 0027). It keeps the lists, so the count follows every
 * change. `?friends` opens it; closing takes that off, so a reload doesn't reopen it.
 */
export function FriendsDialog({ initial }: { initial: FriendPeople }) {
  const [people, setPeople] = useState(initial);
  const [shownFrom, setShownFrom] = useState(initial);
  if (initial !== shownFrom) {
    // Fresh server data: adopt it during render, so there's no frame showing the old lists.
    setShownFrom(initial);
    setPeople(initial);
  }
  const asked = useSearchParams().has("friends");
  const pathname = usePathname();
  const router = useRouter();
  const [opened, setOpened] = useState(false);
  function onOpenChange(open: boolean) {
    setOpened(open);
    if (!open && asked) router.replace(pathname, { scroll: false });
  }
  const friends = people.friends.length;
  const asking = people.incoming.length;

  return (
    <Dialog
      title="Friends"
      open={opened || asked}
      onOpenChange={onOpenChange}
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
