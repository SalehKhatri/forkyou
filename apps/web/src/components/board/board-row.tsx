import type { LeaderboardEntry } from "@forkyou/shared";
import { cx } from "@/lib/cx";
import { formatDuration } from "@/lib/format";
import { languageName } from "@/lib/languages";
import { Avatar, LanguageLogo, Medal, OnlineDot } from "../ui";

/** The board's columns: rank, avatar, developer, top language (from `sm`), time. */
export const BOARD_COLUMNS =
  "grid grid-cols-[44px_30px_minmax(0,1fr)_84px] items-center gap-3 sm:grid-cols-[52px_34px_minmax(0,1fr)_140px_96px] sm:gap-3.5";

/**
 * What a row needs. A board entry fits; so does a preview of someone who isn't on the board yet,
 * with no rank or time rather than made-up ones.
 */
export type BoardRowEntry = Omit<
  LeaderboardEntry,
  "rank" | "totalSeconds" | "style" | "title" | "badges"
> & {
  rank: number | null;
  totalSeconds: number | null;
} & Partial<Pick<LeaderboardEntry, "style" | "title" | "badges">>;

/**
 * One person on the board, on the LED panel. Ranks 1 to 3 get their medal. Your own row is
 * unmistakable whatever happens around it: a cyan ring and glow, a "YOU" tag on its top edge, and
 * Ember peeking over the corner (docs/brand.md → The board). The time is the pixel font, as on
 * every LED panel.
 */
export function BoardRow({
  entry,
  you = false,
  peek = true,
}: {
  entry: BoardRowEntry;
  you?: boolean;
  /** Ember peeking over your row. Off where she's already nearby, like the landing hero. */
  peek?: boolean;
}) {
  const { rank } = entry;
  return (
    <div
      id={you ? "me" : undefined}
      className={cx(
        "relative scroll-mt-24",
        you &&
          "my-3.5 rounded-[14px] outline-2 outline-offset-3 outline-led-accent shadow-[0_0_0_7px_rgb(34_211_238/0.14),0_0_32px_rgb(34_211_238/0.45)]",
      )}
    >
      {you && (
        <>
          <span className="absolute -top-3 left-4 z-10 inline-flex h-5.5 items-center rounded-full bg-led-accent px-2.5 text-[11px] font-bold tracking-[0.08em] text-led">
            YOU
          </span>
          {peek && (
            // biome-ignore lint/performance/noImgElement: a small SVG sticker
            <img
              src="/brand/ember-happy.svg"
              alt=""
              width={52}
              height={52}
              className="sticker ember-breathe absolute -top-7.5 -right-5 z-10 rotate-10"
            />
          )}
        </>
      )}
      <div
        className={cx(
          BOARD_COLUMNS,
          "rounded-[14px] border px-3.5 py-2.5",
          you ? "border-led-accent/60 bg-led-accent/10" : "border-transparent",
        )}
      >
        <span className="flex items-center">
          {rank === null ? null : rank <= 3 ? (
            <Medal rank={rank as 1 | 2 | 3} className="ring-sticker-edge!" />
          ) : (
            <span
              className={cx(
                "pl-2 font-pixel text-xl tabular-nums",
                you ? "text-led-accent" : "text-led-muted",
              )}
            >
              <span className="sr-only">Rank </span>
              {String(rank).padStart(2, "0")}
            </span>
          )}
        </span>
        <Avatar src={entry.avatarUrl} name={entry.username} size={32} onDark />
        <span className="flex min-w-0 items-center gap-2">
          <span className={cx("truncate font-bold", you ? "text-white" : "text-led-fg")}>
            {entry.username}
          </span>
          {entry.online && <OnlineDot onDark />}
        </span>
        <span className="hidden min-w-0 items-center gap-2 text-sm text-led-muted sm:flex">
          {entry.topLanguage && (
            <>
              <LanguageLogo language={entry.topLanguage} onDark />
              <span className="truncate">{languageName(entry.topLanguage)}</span>
            </>
          )}
        </span>
        <span className="text-right font-pixel text-xl glow-accent">
          {entry.totalSeconds === null ? null : formatDuration(entry.totalSeconds)}
        </span>
      </div>
    </div>
  );
}
