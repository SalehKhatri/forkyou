import { LEADERBOARD_RANGES, type LeaderboardRange } from "@forkyou/shared";
import type { Metadata } from "next";
import { CodingNow } from "@/components/board/coding-now";
import { LeaderboardView } from "@/components/board/leaderboard-view";
import {
  getFriends,
  getFriendsBoard,
  getLeaderboard,
  getMe,
  getOnline,
  hasSessionCookie,
} from "@/lib/api.server";
import { DEFAULT_WINDOW } from "@/lib/board";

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
  const params = await searchParams;
  const range = parseRange(params.range);
  // Without a session cookie the friends calls could only answer 401, so they're skipped. With
  // one, they run beside getMe rather than waiting on it.
  const signedIn = await hasSessionCookie();
  const [board, online, me, friendsBoard, friendLists] = await Promise.all([
    getLeaderboard(range),
    getOnline(),
    getMe(),
    signedIn ? getFriendsBoard(range) : null,
    signedIn ? getFriends() : null,
  ]);
  const friends =
    me && friendsBoard
      ? { entries: friendsBoard.entries, count: friendLists ? friendLists.friends.length : null }
      : null;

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

      <LeaderboardView
        range={range}
        everyone={board.entries}
        friends={friends}
        me={me}
        aside={<CodingNow count={online.count} users={online.users} />}
      />
    </div>
  );
}
