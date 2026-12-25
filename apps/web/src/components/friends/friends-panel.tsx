"use client";

import { useState } from "react";
import { Ember } from "../ember";
import { ButtonLink, Card, Notice } from "../ui";
import { CopyProfileLink } from "./copy-profile-link";
import { FriendGroups, type FriendPeople } from "./friend-groups";

const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;

/**
 * The Friends page (ADR 0030, decision 16), shaped like your profile. It keeps the lists, so a
 * change in one section shows at once in the others and in the count.
 */
export function FriendsPanel({
  initial,
  username,
  hidden,
}: {
  initial: FriendPeople;
  username: string;
  /** Hidden by staff: nobody new can find your profile, so there's no link to share. */
  hidden: boolean;
}) {
  const [people, setPeople] = useState(initial);
  const [shownFrom, setShownFrom] = useState(initial);
  if (initial !== shownFrom) {
    // Fresh server data: adopt it during render, so there's no frame showing the old lists.
    setShownFrom(initial);
    setPeople(initial);
  }
  const friends = people.friends.length;
  const hero = (
    <Card
      aria-labelledby="friends-count"
      className="grid items-center gap-x-10 gap-y-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]"
    >
      <div className="flex flex-col gap-4">
        <p
          id="friends-count"
          className="m-0 font-display text-[clamp(34px,5vw,48px)] leading-none font-bold tracking-[-0.03em] tabular-nums"
        >
          {plural(friends, "friend")}
        </p>
        {hidden && (
          <p className="m-0 text-[15px] text-muted">
            While you're hidden from the board, people can't find your profile, so new friends can't
            add you.
          </p>
        )}
        <div className="flex flex-wrap items-center gap-2.5">
          {!hidden && <CopyProfileLink username={username} />}
          {friends > 0 && (
            <ButtonLink href="/leaderboard?range=week&board=friends">Friends board</ButtonLink>
          )}
        </div>
      </div>
      <Ember
        size={friends > 0 ? 88 : 72}
        label="Ember"
        lines={[
          // The count is right beside her, so she adds what to do, not the number again.
          hidden
            ? { mood: "focus", text: "Your friends stay your friends while you're hidden." }
            : friends > 0
              ? { mood: "happy", text: "Send your profile link to race more people." }
              : { mood: "sleep", text: "Send your profile link to the people you know." },
        ]}
      />
    </Card>
  );

  // One FriendGroups for every section, so a single state runs the confirms, the focus and what's
  // announced; it only hands each group back to be placed.
  return (
    <FriendGroups
      people={people}
      setPeople={setPeople}
      groups={["incoming", "friends", "outgoing", "blocked"]}
      label="Your friends and requests"
      headingLevel={2}
      layout={(parts) => (
        <div className="flex flex-col gap-5.5">
          {people.incoming.length > 0 && (
            <Notice tone="info" compact>
              {parts.incoming}
            </Notice>
          )}
          {hero}
          {/* Always there, empty or not, so the page keeps its shape and each says what's next. */}
          <div className="grid items-start gap-5.5 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]">
            <Card>{parts.friends}</Card>
            <div className="flex flex-col gap-5.5">
              <Card>{parts.outgoing}</Card>
              <Card>{parts.blocked}</Card>
            </div>
          </div>
        </div>
      )}
    />
  );
}
