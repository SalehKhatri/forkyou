"use client";

import { LEADERBOARD_RANGES, type LeaderboardRange } from "@forkyou/shared";
import { useRouter } from "next/navigation";
import { useId } from "react";
import { type WhoseBoard, WINDOW_LABEL } from "@/lib/board";
import { SelectMenu } from "../ui";

const OPTIONS = LEADERBOARD_RANGES.map((r) => ({ value: r, label: WINDOW_LABEL[r] }));

/** Changing it loads that window's board, on the same tab. */
export function WindowSelect({
  range,
  board = "everyone",
}: {
  range: LeaderboardRange;
  board?: WhoseBoard;
}) {
  const router = useRouter();
  const label = useId();
  return (
    <>
      <span id={label} className="sr-only">
        Time window
      </span>
      <SelectMenu
        labelledBy={label}
        value={range}
        options={OPTIONS}
        onValueChange={(r) => router.push(boardHref(r, board), { scroll: false })}
        align="end"
        className="rounded-full border border-led-line bg-led-raised pr-3.5 pl-4 text-[15px] font-semibold text-led-fg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-led-accent"
      />
    </>
  );
}

export function boardHref(range: LeaderboardRange, board: WhoseBoard): string {
  return `/leaderboard?range=${range}${board === "friends" ? "&board=friends" : ""}`;
}
