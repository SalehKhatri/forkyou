import type { LeaderboardEntry, LeaderboardRange } from "@forkyou/shared";
import {
  behindNote,
  FRIENDS_SPOT_HEADING,
  findSpot,
  movementText,
  offBoardNote,
  ordinal,
  SPOT_HEADING,
  spotLines,
  type WhoseBoard,
} from "@/lib/board";
import { cx } from "@/lib/cx";
import { formatDuration } from "@/lib/format";
import { Ember } from "../ember";
import { ShareDialog } from "../share/share-dialog";
import { Avatar, Button, Card, ProgressBar } from "../ui";

type YourSpotProps = {
  entries: LeaderboardEntry[];
  range: LeaderboardRange;
  me: { username: string; avatarUrl: string | null };
  /** Whose board the entries are. The friends board says "2nd of 5" and has no milestones. */
  board?: WhoseBoard;
};

/**
 * Your place on the board, as a light card beside it rather than a slice of it: your rank and
 * time, the next people to pass as progress bars, who's right behind you, and Ember. Every number
 * comes from the board, so nothing here is invented (docs/brand.md → The board). On the friends
 * board it's your place among them ("2nd of 5") and the friend to pass next.
 */
export function YourSpot({ entries, range, me, board = "everyone" }: YourSpotProps) {
  const friends = board === "friends";
  const spot = findSpot(entries, me.username, { board });
  const heading = (friends ? FRIENDS_SPOT_HEADING : SPOT_HEADING)[range];
  const avatar = (
    <span className="shrink-0 rounded-full border-4 border-surface shadow-[0_0_0_2px_var(--accent),0_10px_24px_-12px_rgb(12_17_22/0.35)]">
      <Avatar src={me.avatarUrl} name={me.username} size={56} />
    </span>
  );

  if (!spot) {
    return (
      <Card aria-labelledby="your-spot" className="flex items-center gap-4.5 px-7 py-6">
        {avatar}
        <div className="flex flex-col gap-1">
          <h2 id="your-spot" className="text-sm font-semibold text-muted">
            {heading}
          </h2>
          <p className="m-0 font-display text-2xl font-bold tracking-[-0.02em]">
            {friends ? "Not on your friends board yet" : "Not on the board yet"}
          </p>
          <p className="m-0 text-[15px] text-muted">{offBoardNote(entries)}</p>
        </div>
      </Card>
    );
  }

  const behind = behindNote(spot, board);
  return (
    <Card
      aria-labelledby="your-spot"
      className="grid items-center gap-x-10 gap-y-6 px-7 py-6 md:grid-cols-2 lg:grid-cols-3"
    >
      <div className="flex items-center gap-4.5">
        {avatar}
        <div className="flex flex-col gap-0.5">
          <h2 id="your-spot" className="text-sm font-semibold text-muted">
            {heading}
          </h2>
          <p className="m-0 flex flex-wrap items-baseline gap-x-3">
            <span className="font-display text-[52px] leading-none font-extrabold tracking-[-0.03em] text-accent tabular-nums">
              {friends ? ordinal(spot.rank) : `#${spot.rank}`}
            </span>
            <span className="text-xl font-semibold whitespace-nowrap tabular-nums">
              {friends && <span className="text-muted">of {entries.length} · </span>}
              {formatDuration(spot.seconds)}
            </span>
          </p>
          {spot.movement && (
            <p
              className={cx(
                "m-0 text-sm font-semibold text-balance",
                spot.movement.kind === "down" ? "text-muted" : "text-win-text",
              )}
            >
              {/* Who you passed is Ember's first line, right beside this, so it isn't said twice. */}
              {movementText(spot.movement, range)}.
            </p>
          )}
          <span className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <a
              href="#me"
              className="text-sm font-semibold text-accent underline underline-offset-2"
            >
              Jump to your row
            </a>
            {/* The Rank card is this week's rank, so it's offered on the week's board only. */}
            {range === "week" && !friends && (
              <ShareDialog
                initialCard="rank"
                trigger={
                  <Button size="sm" variant="secondary">
                    Share your rank
                  </Button>
                }
              />
            )}
            {/* On the other windows an invisible copy holds its place (it can wrap to a second
                line), so switching windows doesn't move the page. */}
            {range !== "week" && !friends && (
              <Button size="sm" variant="secondary" aria-hidden tabIndex={-1} className="invisible">
                Share your rank
              </Button>
            )}
          </span>
        </div>
      </div>

      <div className="flex min-w-0 flex-col gap-3">
        {spot.goals.map((g) => (
          <div key={g.title} className="flex flex-col gap-1.75">
            <div className="flex items-baseline justify-between gap-3 text-[15px]">
              <span>
                <strong className="font-semibold">{g.title}</strong>{" "}
                <span className="text-muted">{g.sub}</span>
              </span>
              <span
                className={cx(
                  "font-bold whitespace-nowrap tabular-nums",
                  g.tone === "win" ? "text-win-text" : "text-accent",
                )}
              >
                {formatDuration(g.leftSeconds)} to go
              </span>
            </div>
            <ProgressBar
              value={g.progress}
              tone={g.tone}
              label={`Progress to ${g.title.toLowerCase()}`}
            />
          </div>
        ))}
        {spot.goals.length === 0 && (
          <p className="m-0 text-[15px] font-semibold">
            {friends ? "Top of your friends board." : "Top of the board."}
          </p>
        )}
        {behind && <p className="m-0 text-sm text-muted">{behind}</p>}
      </div>

      <Ember
        size={84}
        label="Ask Ember about your rank"
        lines={spotLines(spot, range, board)}
        className="md:col-span-2 lg:col-span-1"
      />
    </Card>
  );
}
