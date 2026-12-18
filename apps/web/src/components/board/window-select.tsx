"use client";

import { LEADERBOARD_RANGES, type LeaderboardRange } from "@forkyou/shared";
import { useRouter } from "next/navigation";
import { useId } from "react";
import { type WhoseBoard, WINDOW_LABEL } from "@/lib/board";

/** The board's time window, on the LED panel. Changing it loads that board, on the same tab. */
export function WindowSelect({
  range,
  board = "everyone",
}: {
  range: LeaderboardRange;
  board?: WhoseBoard;
}) {
  const router = useRouter();
  const id = useId();
  return (
    <span className="relative inline-flex">
      <label htmlFor={id} className="sr-only">
        Time window
      </label>
      <select
        id={id}
        value={range}
        onChange={(e) =>
          router.push(boardHref(e.target.value as LeaderboardRange, board), { scroll: false })
        }
        className="min-h-11 cursor-pointer appearance-none rounded-full border border-led-line bg-led-raised pr-10 pl-4 text-[15px] font-semibold text-led-fg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-led-accent"
      >
        {LEADERBOARD_RANGES.map((r) => (
          <option key={r} value={r}>
            {WINDOW_LABEL[r]}
          </option>
        ))}
      </select>
      <svg
        aria-hidden
        width="12"
        height="12"
        viewBox="0 0 12 12"
        className="pointer-events-none absolute top-1/2 right-3.5 -translate-y-1/2 text-led-fg"
      >
        <path
          d="M2 4l4 4 4-4"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
        />
      </svg>
    </span>
  );
}

/** The leaderboard's address for a window and a tab: `/leaderboard?range=week&board=friends`. */
export function boardHref(range: LeaderboardRange, board: WhoseBoard): string {
  return `/leaderboard?range=${range}${board === "friends" ? "&board=friends" : ""}`;
}
