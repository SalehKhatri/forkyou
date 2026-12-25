"use client";

import { useState } from "react";
import { Ember } from "../ember";
import { ButtonLink, Card, Notice } from "../ui";
import { CopyProfileLink } from "./copy-profile-link";
import { FriendGroups, type FriendPeople } from "./friend-groups";

const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;

/**
 * The Friends page (ADR 0029, decision 16), shaped like your profile. It keeps the lists, so a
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
  const groups = (g: Parameters<typeof FriendGroups>[0]["groups"], label: string) => (
    <FriendGroups people={people} setPeople={setPeople} groups={g} label={label} headingLevel={2} />
  );

  return (
    <div className="flex flex-col gap-5.5">
      {people.incoming.length > 0 && (
        <Notice tone="info">{groups(["incoming"], "Requests waiting for you")}</Notice>
      )}

      <Card
        aria-labelledby="friends-count"
        className="grid items-center gap-x-10 gap-y-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]"
      >
        <div className="flex flex-col gap-4">
          <p
            id="friends-count"
            className="m-0 font-display text-[clamp(34px,5vw,48px)] leading-none font-extrabold tracking-[-0.03em] tabular-nums"
          >
            {plural(friends, "friend")}
          </p>
          {hidden && (
            <p className="m-0 text-[15px] text-muted">
              While you're hidden from the board, people can't find your profile, so new friends
              can't add you.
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
            friends > 0
              ? {
                  mood: "happy",
                  text: hidden
                    ? `You race ${plural(friends, "friend")}.`
                    : `You race ${plural(friends, "friend")}. Send your profile link to race more.`,
                }
              : {
                  mood: "sleep",
                  text: hidden
                    ? "No friends yet."
                    : "No friends yet. Send your profile link to the people you know.",
                },
          ]}
        />
      </Card>

      {(friends > 0 || people.outgoing.length > 0 || people.blocked.length > 0) && (
        <div className="grid items-start gap-5.5 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]">
          {friends > 0 ? (
            <Card>{groups(["friends"], "Everyone you race")}</Card>
          ) : (
            <span className="hidden lg:block" />
          )}
          <div className="flex flex-col gap-5.5">
            {people.outgoing.length > 0 && (
              <Card>{groups(["outgoing"], "Requests waiting on others")}</Card>
            )}
            {people.blocked.length > 0 && <Card>{groups(["blocked"], "People you blocked")}</Card>}
          </div>
        </div>
      )}
    </div>
  );
}
