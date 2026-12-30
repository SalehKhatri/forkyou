import type { LeaderboardEntry, LeaderboardRange } from "@forkyou/shared";
import Link from "next/link";
import type { ReactNode } from "react";
import { cx } from "@/lib/cx";
import { formatDuration } from "@/lib/format";
import { Avatar, ButtonLink, Card } from "../ui";
import { boardHref } from "./window-select";

const SHOWN = 5;

/** Beside the leaderboard (ADR 0030); the full list is the board's Friends tab. */
export function YourFriends({
  entries,
  count,
  you,
  range,
  windowLabel,
}: {
  entries: LeaderboardEntry[];
  /** How many friends you have, whether or not they have time in this window; null if unknown. */
  count: number | null;
  you: string;
  range: LeaderboardRange;
  /** "last 24 hours", for when nobody has time yet. */
  windowLabel: string;
}) {
  return (
    <TopRowsCard
      id="your-friends"
      title="Your friends"
      entries={entries}
      you={you}
      empty={
        count === 0
          ? "No friends yet. Race the people you know."
          : `Nobody's coded in the ${windowLabel} yet.`
      }
      more={{ href: boardHref(range, "friends"), tab: "Friends" }}
      cut
    >
      <ButtonLink href="/friends" size="sm" className="self-start max-sm:min-h-11">
        Add friends
      </ButtonLink>
    </TopRowsCard>
  );
}

/**
 * The top of the public board, in the same card while the Friends tab is open, so the side column
 * never repeats the board beside it and keeps its size when you switch tabs.
 */
export function TopOfTheBoard({
  entries,
  you,
  range,
  windowLabel,
}: {
  entries: LeaderboardEntry[];
  /** Your username, or undefined when you're hidden from the public board. */
  you: string | undefined;
  range: LeaderboardRange;
  windowLabel: string;
}) {
  return (
    <TopRowsCard
      id="top-of-the-board"
      title="Top of the board"
      entries={entries}
      you={you}
      empty={`Nobody's coded in the ${windowLabel} yet.`}
      more={{ href: boardHref(range, "everyone"), tab: "Everyone" }}
    />
  );
}

function TopRowsCard({
  id,
  title,
  entries,
  you,
  empty,
  more,
  cut = false,
  children,
}: {
  id: string;
  title: string;
  entries: LeaderboardEntry[];
  you: string | undefined;
  empty: string;
  more: { href: string; tab: string };
  /** Says in the heading that the list stops at the top few. */
  cut?: boolean;
  children?: ReactNode;
}) {
  const rest = entries.length - Math.min(entries.length, SHOWN);
  return (
    <Card aria-labelledby={id} className="flex flex-col gap-3 p-5.5">
      <h2 id={id} className="flex flex-wrap items-baseline gap-x-2 text-base font-bold">
        {title}
        {cut && rest > 0 && <span className="text-sm font-normal text-muted">top {SHOWN}</span>}
      </h2>
      {entries.length === 0 ? (
        <p className="m-0 text-[15px] text-muted">{empty}</p>
      ) : (
        <ol className="-mx-2 my-0 flex list-none flex-col gap-1 p-0">
          {entries.slice(0, SHOWN).map((e) => (
            <li
              key={e.username}
              className={cx(
                "grid grid-cols-[22px_26px_minmax(0,1fr)_auto] items-center gap-2.5 rounded-[10px] px-2 py-1.75",
                e.username === you && "bg-accent-soft",
              )}
            >
              <span className="font-display text-[15px] font-bold text-muted tabular-nums">
                {e.rank}
              </span>
              <Avatar src={e.avatarUrl} name={e.username} size={26} />
              {/* As on board rows: a display name always with the username, which wraps under it
                  when both don't fit. */}
              <span className="flex min-w-0 flex-wrap items-baseline gap-x-1.5 text-[15px] font-semibold">
                {e.displayName && (
                  <>
                    <bdi className="max-w-full truncate">{e.displayName}</bdi>
                    <span className="sr-only">, </span>
                  </>
                )}
                {/* "(you)" stays with the username, so a wrapped row is two lines, not three. */}
                <span className="flex min-w-0 max-w-full items-baseline gap-1">
                  <span
                    className={cx(
                      "min-w-0 truncate",
                      e.displayName && "font-mono text-xs font-normal text-muted",
                    )}
                  >
                    {e.displayName ? `@${e.username}` : e.username}
                  </span>
                  {e.username === you && (
                    <span className="shrink-0 font-normal text-muted"> (you)</span>
                  )}
                </span>
              </span>
              <span className="font-display text-[15px] font-semibold text-accent tabular-nums">
                {formatDuration(e.totalSeconds)}
              </span>
            </li>
          ))}
        </ol>
      )}
      {rest > 0 && (
        <Link
          href={more.href}
          className="self-start rounded-sm text-sm text-muted underline underline-offset-2 hover:text-fg max-sm:inline-flex max-sm:min-h-11 max-sm:items-center focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        >
          and {rest} more on the {more.tab} tab
        </Link>
      )}
      {children}
    </Card>
  );
}
