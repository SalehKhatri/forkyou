import type { LeaderboardEntry, LeaderboardRange } from "@forkyou/shared";
import {
  behindNote,
  findSpot,
  movementText,
  offBoardNote,
  SPOT_HEADING,
  spotLines,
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
};

/**
 * Your place on the board, as a light card beside it rather than a slice of it: your rank and
 * time, the next people to pass as progress bars, who's right behind you, and Ember. Every number
 * comes from the board, so nothing here is invented (docs/brand.md → The board).
 */
export function YourSpot({ entries, range, me }: YourSpotProps) {
  const spot = findSpot(entries, me.username);
  const heading = SPOT_HEADING[range];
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
            Not on the board yet
          </p>
          <p className="m-0 text-[15px] text-muted">{offBoardNote(entries)}</p>
        </div>
      </Card>
    );
  }

  const behind = behindNote(spot);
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
          <p className="m-0 flex items-baseline gap-3">
            <span className="font-display text-[52px] leading-none font-extrabold tracking-[-0.03em] text-accent tabular-nums">
              #{spot.rank}
            </span>
            <span className="text-xl font-semibold tabular-nums">
              {formatDuration(spot.seconds)}
            </span>
          </p>
          {spot.movement && (
            <p
              className={cx(
                "m-0 text-sm font-semibold",
                spot.movement.kind === "down" ? "text-muted" : "text-win-text",
              )}
            >
              {movementText(spot.movement, range)}
              {/* The one place a pass names someone (ADR 0016, docs/brand.md → Voice). */}
              {spot.passed && `. You passed ${spot.passed}.`}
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
            {range === "week" && (
              <ShareDialog
                initialCard="rank"
                entry={entries.find((e) => e.username === me.username) ?? null}
                trigger={
                  <Button size="sm" variant="secondary">
                    Share your rank
                  </Button>
                }
              />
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
          <p className="m-0 text-[15px] font-semibold">Top of the board.</p>
        )}
        {behind && <p className="m-0 text-sm text-muted">{behind}</p>}
      </div>

      <Ember
        size={84}
        label="Ask Ember about your rank"
        lines={spotLines(spot, range)}
        className="md:col-span-2 lg:col-span-1"
      />
    </Card>
  );
}
