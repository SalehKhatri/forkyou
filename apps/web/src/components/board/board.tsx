import type { LeaderboardEntry, LeaderboardRange } from "@forkyou/shared";
import type { ReactNode } from "react";
import { cx } from "@/lib/cx";
import { LedPanel } from "../ui";
import { BOARD_COLUMNS, BoardRow } from "./board-row";

type BoardProps = {
  entries: LeaderboardEntry[];
  yourUsername?: string;
  /** For screen readers: "Leaderboard, last 24 hours". */
  label: string;
  /** Above the column headers, like the time-window dropdown. */
  controls?: ReactNode;
  headers?: boolean;
  /** Ember peeking over your row; off where she's already nearby, like the landing hero. */
  peek?: boolean;
  /** Which board this is, so rows show how people moved (ADR 0023). Left out, they show none. */
  range?: LeaderboardRange;
};

/**
 * Up to the top 100 as one ordered list, under headers that stay in view while you scroll. No
 * podium: every rank is a row.
 */
export function Board({ controls, ...list }: BoardProps) {
  return (
    <LedPanel className="@container rounded-[28px] px-4.5 pt-5.5 pb-4.5">
      {controls && <div className="mx-2 mb-4.5">{controls}</div>}
      <BoardList {...list} />
    </LedPanel>
  );
}

/**
 * The board's rows and column headers without the panel, for a page that puts several lists in one
 * panel (the leaderboard's Everyone / Friends tabs). Inside an `@container` LED panel.
 */
export function BoardList({
  entries,
  yourUsername,
  label,
  headers = true,
  peek = true,
  range,
  empty = "Nothing on the board yet. Open a file and start working.",
}: Omit<BoardProps, "controls"> & {
  empty?: ReactNode;
}) {
  if (entries.length === 0) {
    return <div className="px-3.5 py-10 text-[15px] text-led-fg/80">{empty}</div>;
  }
  return (
    <>
      {headers && (
        <div
          aria-hidden
          className={cx(
            BOARD_COLUMNS,
            "sticky top-0 z-20 mb-1.5 border-b border-led-line bg-led px-2.5 pt-2 pb-2.5 font-mono @2xs:px-3.5 text-xs text-led-muted",
          )}
        >
          <span>Rank</span>
          <span data-cell="avatar-header" className="hidden @2xs:block" />
          <span>Developer</span>
          <span className="hidden @md:block">Badges</span>
          {/* The column is only a logo until 672 px, too narrow for its header. */}
          <span className="hidden @md:block">
            <span className="hidden @2xl:inline">Top language</span>
          </span>
          <span className="text-right">Time</span>
        </div>
      )}
      <ol aria-label={label} className="m-0 flex list-none flex-col gap-1 p-0">
        {entries.map((e) => (
          <li key={e.username}>
            <BoardRow entry={e} you={e.username === yourUsername} peek={peek} range={range} />
          </li>
        ))}
      </ol>
    </>
  );
}
