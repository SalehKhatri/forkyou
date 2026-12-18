import { LEADERBOARD_RANGES, type LeaderboardRange } from "@forkyou/shared";
import type { Metadata } from "next";
import { Board } from "@/components/board/board";
import { CodingNow } from "@/components/board/coding-now";
import { WindowSelect } from "@/components/board/window-select";
import { YourSpot } from "@/components/board/your-spot";
import { HiddenNotice } from "@/components/hidden-notice";
import { getLeaderboard, getMe, getOnline } from "@/lib/api.server";
import { DEFAULT_WINDOW, WINDOW_LABEL } from "@/lib/board";

export const metadata: Metadata = { title: "Leaderboard" };

function parseRange(raw: string | undefined): LeaderboardRange {
  return (LEADERBOARD_RANGES as readonly string[]).includes(raw ?? "")
    ? (raw as LeaderboardRange)
    : DEFAULT_WINDOW;
}

export default async function LeaderboardPage({
  searchParams,
}: {
  searchParams: Promise<{ range?: string }>;
}) {
  const range = parseRange((await searchParams).range);
  const [board, online, me] = await Promise.all([getLeaderboard(range), getOnline(), getMe()]);

  return (
    <div className="flex flex-col gap-5.5 pt-3">
      <div className="flex flex-col gap-2">
        <h1 className="font-display text-[clamp(40px,6vw,64px)] leading-none font-extrabold tracking-[-0.04em]">
          The <span className="font-serif font-normal text-accent italic">board.</span>
        </h1>
        <p className="m-0 text-base text-muted">
          Ranked by time spent coding. Updates every 30 seconds.
        </p>
      </div>

      {me &&
        (me.leaderboardHidden ? (
          <HiddenNotice reason={me.leaderboardHiddenReason} />
        ) : (
          <YourSpot entries={board.entries} range={range} me={me} />
        ))}

      <div className="flex flex-wrap items-start gap-5.5">
        <section aria-labelledby="board" className="min-w-0 flex-[999_1_640px]">
          <Board
            entries={board.entries}
            you={me && !me.leaderboardHidden ? me.username : undefined}
            label={`Leaderboard, ${WINDOW_LABEL[range].toLowerCase()}`}
            range={range}
            controls={
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 id="board" className="font-pixel text-xl glow-accent">
                  TOP 100
                </h2>
                <WindowSelect range={range} />
              </div>
            }
          />
        </section>
        <aside className="flex min-w-0 flex-[1_1_280px] flex-col gap-5">
          <CodingNow count={online.count} users={online.users} />
        </aside>
      </div>
    </div>
  );
}
