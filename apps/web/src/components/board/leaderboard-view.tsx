"use client";

import type { LeaderboardEntry, LeaderboardRange } from "@forkyou/shared";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { type ReactNode, useState } from "react";
import { type WhoseBoard, WINDOW_LABEL } from "@/lib/board";
import { HiddenNotice } from "../hidden-notice";
import { ButtonLink, LedPanel, Tab, TabList, TabPanel, Tabs } from "../ui";
import { BoardList } from "./board";
import { boardHref, WindowSelect } from "./window-select";
import { TopOfTheBoard, YourFriends } from "./your-friends";
import { YourSpot } from "./your-spot";

type Me = {
  username: string;
  avatarUrl: string | null;
  leaderboardHidden: boolean;
  leaderboardHiddenReason: string | null;
};

/**
 * The friends board, or null when it couldn't be loaded (signed out, or the API failed: `me`
 * tells them apart). `count` is null when the friend list couldn't be loaded.
 */
type Friends = { entries: LeaderboardEntry[]; count: number | null } | null;

const boardIn = (params: URLSearchParams | null): WhoseBoard =>
  params?.get("board") === "friends" ? "friends" : "everyone";

/**
 * The leaderboard's Everyone / Friends tabs (ADR 0027), with Your spot above them following the
 * tab you're on. Both boards come from the server, so switching is instant. The address
 * (`?board=friends`) is the tab's source of truth: a reload, a shared link, Back or a link to the
 * other tab opens the tab it names, and the time window keeps it.
 */
export function LeaderboardView({
  range,
  everyone,
  friends,
  me,
  aside,
}: {
  range: LeaderboardRange;
  everyone: LeaderboardEntry[];
  friends: Friends;
  me: Me | null;
  /** The top of the side column; the card for the other board follows it. */
  aside: ReactNode;
}) {
  // Clicking a tab answers at once; a new address (Back, a link) resets it to the address's tab.
  const fromAddress = boardIn(useSearchParams());
  const [board, setBoard] = useState<WhoseBoard>(fromAddress);
  const [address, setAddress] = useState<WhoseBoard>(fromAddress);
  if (fromAddress !== address) {
    setAddress(fromAddress);
    setBoard(fromAddress);
  }

  function choose(value: string) {
    const next = value as WhoseBoard;
    setBoard(next);
    window.history.replaceState(null, "", boardHref(range, next));
  }

  // Staff hiding an account takes it off the public board, not off its own friends board. A
  // friends board that didn't load has no spot to show.
  const spot =
    me &&
    (board === "friends" ? (
      friends && <YourSpot entries={friends.entries} range={range} me={me} board="friends" />
    ) : me.leaderboardHidden ? (
      <HiddenNotice reason={me.leaderboardHiddenReason} />
    ) : (
      <YourSpot entries={everyone} range={range} me={me} />
    ));
  const windowLabel = WINDOW_LABEL[range].toLowerCase();
  // The side card shows the board you're not looking at, so it never repeats the one beside it
  // and the column keeps its size when you switch. No friends board, no card on either tab.
  const peek =
    me &&
    friends &&
    (board === "friends" ? (
      <TopOfTheBoard
        entries={everyone}
        you={me.leaderboardHidden ? undefined : me.username}
        range={range}
        windowLabel={windowLabel}
      />
    ) : (
      <YourFriends
        entries={friends.entries}
        count={friends.count}
        you={me.username}
        range={range}
        windowLabel={windowLabel}
      />
    ));

  return (
    <Tabs value={board} onValueChange={choose} className="flex flex-col gap-5.5">
      {spot}
      <div className="flex flex-wrap items-start gap-5.5">
        <section aria-labelledby="board" className="min-w-0 flex-[999_1_640px]">
          <LedPanel className="@container rounded-[28px] px-4.5 pt-5.5 pb-4.5">
            <div className="mx-2 mb-4.5 flex flex-wrap items-center justify-between gap-3">
              <h2 id="board" className="sr-only">
                {board === "friends" ? "Your friends board" : "Top 100"}
              </h2>
              <TabList variant="led" aria-label="Whose board">
                <Tab variant="led" value="everyone">
                  Everyone
                </Tab>
                <Tab variant="led" value="friends">
                  Friends
                </Tab>
              </TabList>
              <WindowSelect range={range} board={board} />
            </div>
            <TabPanel variant="led" value="everyone">
              <BoardList
                entries={everyone}
                you={me && !me.leaderboardHidden ? me.username : undefined}
                label={`Leaderboard, ${windowLabel}`}
                range={range}
              />
            </TabPanel>
            <TabPanel variant="led" value="friends">
              {!me ? (
                <SignedOutFriends range={range} />
              ) : friends ? (
                <FriendsBoard friends={friends} you={me.username} windowLabel={windowLabel} />
              ) : (
                <p className="m-0 px-3.5 py-10 text-[15px] text-led-fg/80">
                  Your friends board couldn't load. Try again in a minute.
                </p>
              )}
            </TabPanel>
          </LedPanel>
        </section>
        <aside className="flex min-w-0 flex-[1_1_280px] flex-col gap-5">
          {aside}
          {peek}
        </aside>
      </div>
    </Tabs>
  );
}

const ledLink =
  "font-semibold text-led-accent underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-led-accent";

/** You and your friends, with a nudge to add some while it's only you. */
function FriendsBoard({
  friends,
  you,
  windowLabel,
}: {
  friends: NonNullable<Friends>;
  you: string;
  windowLabel: string;
}) {
  const addSome =
    friends.count === 0 ? (
      <p className="m-0 px-3.5 pt-4 text-[15px] text-led-fg/80">
        Just you so far.{" "}
        <Link href="/settings#friends" className={ledLink}>
          Send someone your friend link
        </Link>{" "}
        to race them here.
      </p>
    ) : null;
  return (
    <>
      <BoardList
        entries={friends.entries}
        you={you}
        label={`Friends board, ${windowLabel}`}
        empty={
          friends.count === 0
            ? addSome
            : `Nobody here has coded in the ${windowLabel} yet. Be the first.`
        }
      />
      {friends.entries.length > 0 && addSome}
    </>
  );
}

function SignedOutFriends({ range }: { range: LeaderboardRange }) {
  return (
    <div className="flex flex-col items-start gap-3 px-3.5 py-10 text-[15px] text-led-fg/80">
      <p className="m-0">Race the people you know on a board of your own.</p>
      <ButtonLink
        href={`/login?next=${encodeURIComponent(boardHref(range, "friends"))}`}
        variant="primary"
        size="sm"
        className="max-sm:min-h-11"
      >
        Sign in
      </ButtonLink>
    </div>
  );
}
