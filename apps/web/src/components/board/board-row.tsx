import {
  type LeaderboardEntry,
  type LeaderboardRange,
  type RowStyle,
  TITLES,
} from "@forkyou/shared";
import Link from "next/link";
import { badgeArt, tierName } from "@/lib/badges";
import { type Movement, movementText, rankMovement } from "@/lib/board";
import { cx } from "@/lib/cx";
import { formatDuration } from "@/lib/format";
import { languageName } from "@/lib/languages";
import { Avatar, LanguageLogo, Medal, OnlineDot } from "../ui";

/**
 * The columns follow the board's width, not the window's (container queries: @2xs is 288 px, @md
 * 448, @2xl 672), so a narrow card never squeezes the name out. Every row and the header share
 * them so they line up; the time column is fixed, wide enough for "123h 45m" at TIME_SIZE.
 */
export const BOARD_COLUMNS =
  "grid grid-cols-[36px_minmax(0,1fr)_auto] items-center gap-2.5 @2xs:grid-cols-[44px_30px_minmax(0,1fr)_88px] @2xs:gap-3 @md:grid-cols-[44px_30px_minmax(0,1fr)_92px_24px_88px] @md:gap-2.5 @2xl:grid-cols-[52px_34px_minmax(0,1fr)_96px_140px_104px] @2xl:gap-3.5";

/** BOARD_COLUMNS without the rank, for a row drawn off the board: an empty column looks indented. */
const UNRANKED_COLUMNS =
  "grid grid-cols-[30px_minmax(0,1fr)_auto] items-center gap-2.5 @2xs:grid-cols-[30px_minmax(0,1fr)_88px] @2xs:gap-3 @md:grid-cols-[30px_minmax(0,1fr)_92px_24px_88px] @md:gap-2.5 @2xl:grid-cols-[34px_minmax(0,1fr)_96px_140px_104px] @2xl:gap-3.5";

const NAME = "flex min-w-0 flex-wrap items-baseline gap-x-1.5 font-bold";

/**
 * Matched to the time column's width in BOARD_COLUMNS. Below @2xs that column fits its text, so a
 * phone-narrow board gives the name the room: the time is right-aligned, so rows still line up.
 */
const TIME_SIZE = "text-sm @2xs:text-lg @2xl:text-xl";

export const STYLE_CLASS: Record<RowStyle, string> = {
  plain: "",
  neon: "row-neon",
  ember: "row-ember",
  night: "row-night",
  pixel: "row-pixel",
  gold: "row-gold",
};

/**
 * What a row needs. A board entry fits; so does a preview of someone who isn't on the board yet,
 * with no rank or time rather than made-up ones.
 */
export type BoardRowEntry = Omit<
  LeaderboardEntry,
  "rank" | "totalSeconds" | "style" | "title" | "badges" | "previousRank"
> & {
  rank: number | null;
  totalSeconds: number | null;
} & Partial<Pick<LeaderboardEntry, "style" | "title" | "badges" | "previousRank">>;

/**
 * Your own row is unmistakable whatever surrounds it: cyan ring, "YOU" tag and Ember. A profile
 * link covers the whole row, so the row is one link and nothing in it is a second control.
 */
export function BoardRow({
  entry,
  you = false,
  peek = true,
  anchor = true,
  range,
  link = true,
}: {
  entry: BoardRowEntry;
  you?: boolean;
  /** Ember peeking over your row. Off where she's already nearby, like the landing hero. */
  peek?: boolean;
  /** Your row is `#me`, the board's "jump to me" target. Off for copies of it, like previews. */
  anchor?: boolean;
  /** The board this row is on, for its movement; previews leave it out and show none. */
  range?: LeaderboardRange;
  /** Link to their profile if they have one. Off for copies of a row, like previews. */
  link?: boolean;
}) {
  const { rank } = entry;
  const href = link && entry.hasProfile ? `/u/${encodeURIComponent(entry.username)}` : null;
  const style = entry.style ?? "plain";
  const styled = style !== "plain";
  const title = entry.title ? TITLES[entry.title].label : null;
  const badges = entry.badges ?? [];
  const nameStyle = cx(
    style === "pixel" && "font-pixel text-lg font-normal",
    styled ? "text-(--row-name)" : you ? "text-white" : "text-led-fg",
  );
  const movement =
    range && entry.rank !== null ? rankMovement({ ...entry, rank: entry.rank }) : null;
  // After the name from 512 px, on the line under it on narrower boards; only one shows.
  const mark = movement && range && (
    <MovementMark movement={movement} text={movementText(movement, range)} styled={styled} />
  );
  return (
    <div
      id={you && anchor ? "me" : undefined}
      className={cx(
        "@container relative scroll-mt-24",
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
      {/* A style replaces your row's own tint; the cyan ring around it still says it's you. */}
      <div
        data-style={style}
        className={cx(
          rank === null ? UNRANKED_COLUMNS : BOARD_COLUMNS,
          "relative rounded-[14px] border px-2.5 py-2.5 @2xs:px-3.5",
          styled
            ? STYLE_CLASS[style]
            : you
              ? "border-led-accent/60 bg-led-accent/10"
              : "border-transparent",
          // Hovering a linked row raises it like an LED tile; a style keeps its colours.
          href && !styled && !you && "has-[a:hover]:border-led-line has-[a:hover]:bg-led-off",
        )}
      >
        {rank !== null && (
          <span className="flex items-center">
            {rank <= 3 ? (
              <Medal rank={rank as 1 | 2 | 3} className="ring-sticker-edge!" />
            ) : (
              <span
                className={cx(
                  "font-pixel text-lg tabular-nums @2xs:pl-2 @2xs:text-xl",
                  styled ? "text-(--row-rank)" : you ? "text-led-accent" : "text-led-muted",
                )}
              >
                <span className="sr-only">Rank </span>
                {String(rank).padStart(2, "0")}
              </span>
            )}
          </span>
        )}
        <span data-cell="avatar" className={rank === null ? "flex" : "hidden @2xs:flex"}>
          <Avatar src={entry.avatarUrl} name={entry.username} size={32} onLedPanel />
        </span>
        <span className="flex min-w-0 flex-col">
          <span className="flex min-w-0 items-center gap-1.5">
            {href ? (
              // The link's ::after covers the row, so a click anywhere on it opens the profile and
              // the focus ring goes round the whole row.
              <Link
                href={href}
                className={cx(
                  NAME,
                  nameStyle,
                  "underline-offset-3 outline-none after:absolute after:inset-0 after:rounded-[14px] hover:underline focus-visible:after:outline-2 focus-visible:after:outline-offset-2 focus-visible:after:outline-led-accent",
                )}
              >
                <RowName entry={entry} styled={styled} />
              </Link>
            ) : (
              <span className={cx(NAME, nameStyle)}>
                <RowName entry={entry} styled={styled} />
              </span>
            )}
            {style === "ember" && (
              // biome-ignore lint/performance/noImgElement: a small SVG sticker
              <img
                src="/brand/streak-flame.svg"
                alt=""
                width={15}
                height={15}
                className="shrink-0"
              />
            )}
            {style === "night" && <Moon />}
            {entry.online && <OnlineDot onLedPanel />}
            {mark && <span className="hidden @lg:flex">{mark}</span>}
          </span>
          {(title || mark) && (
            <span className="flex min-w-0 items-center gap-1">
              {title && (
                <span
                  className={cx(
                    "truncate text-xs",
                    styled ? "text-(--row-title)" : "text-led-muted",
                  )}
                >
                  {title}
                </span>
              )}
              {/* On a narrow board the name needs the room, so the movement drops to this line. */}
              {mark && <span className="flex @lg:hidden">{mark}</span>}
            </span>
          )}
        </span>
        {/* Above the row's link, so each badge's name still shows on hover. */}
        <span className="relative z-10 hidden items-center gap-0.5 justify-self-start @md:flex">
          {badges.map(({ badge, tier }) => {
            const art = badgeArt(badge, tier);
            return (
              // biome-ignore lint/performance/noImgElement: small SVG artwork
              <img
                key={badge}
                src={art.src}
                alt={tierName(badge, tier)}
                title={tierName(badge, tier)}
                width={Math.round(26 * art.scale)}
                height={Math.round(26 * art.scale)}
                className={cx(art.scale > 1 && "-my-1")}
              />
            );
          })}
        </span>
        <span
          className={cx(
            "hidden min-w-0 items-center gap-2 text-sm @md:flex",
            styled ? "text-(--row-title)" : "text-led-muted",
          )}
        >
          {entry.topLanguage && (
            <>
              <LanguageLogo language={entry.topLanguage} onLedPanel />
              {/* Only the logo until there's room for the name; screen readers always get it. */}
              <span className="sr-only truncate @2xl:not-sr-only">
                {languageName(entry.topLanguage)}
              </span>
            </>
          )}
        </span>
        <span
          className={cx(
            "text-right font-pixel whitespace-nowrap",
            TIME_SIZE,
            styled ? "text-(--row-time)" : "glow-accent",
          )}
        >
          {entry.totalSeconds === null ? null : formatDuration(entry.totalSeconds)}
        </span>
      </div>
    </div>
  );
}

/**
 * The display name, then the username beside it: never one without the other. When both don't
 * fit, the username drops under the name; `<bdi>` keeps a right-to-left name from swapping places.
 */
function RowName({ entry, styled }: { entry: BoardRowEntry; styled: boolean }) {
  if (!entry.displayName) return <span className="max-w-full truncate">{entry.username}</span>;
  return (
    <>
      <bdi className="max-w-full truncate">{entry.displayName}</bdi>
      <span className="sr-only">, </span>
      <span
        className={cx(
          "max-w-full truncate font-mono text-xs font-normal",
          styled ? "text-(--row-title)" : "text-led-muted",
        )}
      >
        @{entry.username}
      </span>
    </>
  );
}

function Moon() {
  return (
    <svg
      aria-hidden="true"
      width="12"
      height="12"
      viewBox="0 0 24 24"
      className="shrink-0 text-(--row-title)"
    >
      <path d="M19.5 14.5A8 8 0 1 1 9.5 4.5a6.5 6.5 0 0 0 10 10z" fill="currentColor" />
    </svg>
  );
}

/**
 * Movement since the board's comparison point (ADR 0023), beside the name so the rank column
 * stays clean. Pixel font at its 14 px floor, so the markers read as one family. Amber up or new,
 * muted down: never red, dropping isn't failing. Screen readers get it in words, spaced and
 * stopped so it doesn't run into the name or the title.
 */
function MovementMark({
  movement,
  text,
  styled,
}: {
  movement: Movement;
  text: string;
  styled: boolean;
}) {
  return (
    <span className="flex shrink-0 items-center">
      <span className="sr-only">{` ${text}.`}</span>
      {movement.kind === "new" ? (
        <span
          aria-hidden
          className={cx(
            "font-pixel text-[14px] leading-none",
            styled ? "text-(--row-rank)" : "text-win",
          )}
        >
          NEW
        </span>
      ) : (
        <span
          aria-hidden
          className={cx(
            "inline-flex items-center gap-[3px] font-pixel text-[14px] leading-none tabular-nums",
            styled ? "text-(--row-rank)" : movement.kind === "up" ? "text-win" : "text-led-muted",
          )}
        >
          <svg
            width="10"
            height="10"
            viewBox="0 0 24 24"
            aria-hidden
            className={movement.kind === "down" ? "rotate-180" : undefined}
          >
            <path d="M12 4l8 10h-5v6H9v-6H4z" fill="currentColor" />
          </svg>
          {movement.places}
        </span>
      )}
    </span>
  );
}
