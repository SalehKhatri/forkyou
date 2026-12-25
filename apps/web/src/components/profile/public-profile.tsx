// Someone's public profile (ADR 0030). A profile never disagrees with a board.

import type { PublicProfile as Profile } from "@forkyou/shared";
import Link from "next/link";
import type { ReactNode } from "react";
import { earnedShelf } from "@/lib/badges";
import { WINDOW_LABEL } from "@/lib/board";
import { cx } from "@/lib/cx";
import { languageName } from "@/lib/languages";
import { publicBoards, publicLines } from "@/lib/public-profile";
import { BoardRow } from "../board/board-row";
import { PublicStreak } from "../charts/streak-track";
import { Ember } from "../ember";
import { Avatar, Card, LanguageLogo, LedPanel, OnlineDot } from "../ui";

/** Each sticker leans a little, never two neighbours the same way (docs/brand.md → Badges). */
const TILTS = ["-rotate-[5deg]", "rotate-[4deg]", "rotate-[5deg]", "-rotate-[4deg]"];

/**
 * Built from the parts of your own, each fact said once. Only what `GET /v1/users/:username`
 * sends: never projects, days, hours, lines, editors, or their name.
 */
export function PublicProfile({
  profile,
  action,
}: {
  profile: Profile;
  /** Under the name: what you can do about this person, like Add friend. */
  action?: ReactNode;
}) {
  const { username, week, codingNow } = profile;
  const boards = publicBoards(profile);
  const badges = earnedShelf(profile.badges);
  const row = {
    username,
    avatarUrl: profile.avatarUrl,
    // The header names the week's top language. The rows leave it out: the API sends only the
    // week's, which could differ on the other boards, and a language on one row in three looks
    // like missing data.
    topLanguage: null,
    online: codingNow !== null,
    style: profile.row.style,
    title: profile.row.title,
    badges: profile.row.badges,
  };

  return (
    <div className="flex flex-col gap-5.5">
      <Card
        aria-labelledby="profile-name"
        className="grid items-start gap-x-10 gap-y-6 p-6.5 lg:grid-cols-2"
      >
        {/* Below sm the action takes a full row under the avatar, so its buttons fit on one line on
            a phone; from sm up it sits under the name. */}
        <div className="grid min-w-0 grid-cols-[auto_minmax(0,1fr)] items-center gap-x-5 gap-y-4 sm:gap-y-2">
          <span
            className={cx(
              "shrink-0 self-center sm:self-start rounded-full border-4 border-surface shadow-[0_0_0_1px_var(--border),0_10px_24px_-12px_rgb(12_17_22/0.35)]",
              action != null && "sm:row-span-2",
            )}
          >
            <Avatar src={profile.avatarUrl} name={username} size={80} />
          </span>
          <div className="flex min-w-0 flex-col gap-2">
            <h1
              id="profile-name"
              className={cx(
                "font-display leading-tight font-extrabold tracking-[-0.03em] [overflow-wrap:anywhere] sm:truncate sm:text-[clamp(34px,5vw,48px)] sm:leading-none",
                // On a phone a long name gets a smaller size, so it wraps onto two lines, not three.
                username.length > 12
                  ? "text-[clamp(20px,6vw,34px)]"
                  : "text-[clamp(26px,7.5vw,34px)]",
              )}
            >
              {username}
            </h1>
            <p className="m-0 flex flex-wrap items-center gap-x-3 gap-y-1 text-[15px] text-muted">
              {/* Board rows under 448 px hide the language, so the header always says it. */}
              {week.topLanguage && (
                <span className="inline-flex items-center gap-1.5">
                  <LanguageLogo language={week.topLanguage} />
                  {languageName(week.topLanguage)}
                </span>
              )}
              {codingNow && (
                <span className="inline-flex items-center gap-1.5">
                  <OnlineDot />
                  {codingNow.language
                    ? `Coding in ${languageName(codingNow.language)} now`
                    : "Coding now"}
                </span>
              )}
            </p>
          </div>
          {action && <div className="col-span-2 sm:col-span-1 sm:col-start-2">{action}</div>}
        </div>
        <div className="min-w-0">
          <Ember size={104} label="Ask Ember for something else" lines={publicLines(profile)} />
        </div>
      </Card>

      <section aria-labelledby="boards-title">
        <LedPanel className="flex flex-col gap-3 rounded-[28px] px-3 pt-5 pb-3.5 sm:px-4.5">
          <h2 id="boards-title" className="mx-2 font-pixel text-xl glow-accent">
            ON THE BOARD
          </h2>
          {boards.length === 0 ? (
            <>
              <BoardRow entry={{ ...row, rank: null, totalSeconds: null }} link={false} />
              <p className="m-0 px-2 text-sm text-led-muted">
                Not in the top 100 on any board right now.
              </p>
            </>
          ) : (
            <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
              {boards.map((b) => (
                <li key={b.range} className="flex flex-col">
                  {/* 44 px tall to tap; the negative margin keeps the row close. */}
                  <Link
                    href={`/leaderboard?range=${b.range}`}
                    className="-mb-2 inline-flex min-h-11 items-center self-start rounded-lg px-2 font-mono text-xs text-led-muted underline decoration-led-line underline-offset-3 hover:text-led-fg hover:decoration-current focus-visible:outline-2 focus-visible:outline-led-accent"
                  >
                    {WINDOW_LABEL[b.range]}
                  </Link>
                  <BoardRow
                    entry={{
                      ...row,
                      rank: b.rank,
                      totalSeconds: b.totalSeconds,
                      previousRank: b.previousRank,
                    }}
                    range={b.range}
                    link={false}
                  />
                </li>
              ))}
            </ul>
          )}
        </LedPanel>
      </section>

      <PublicStreak username={username} streak={profile.streak} />

      <Card aria-labelledby="badges-title" className="flex flex-col gap-4 p-6.5">
        <div className="flex items-center gap-3">
          <h2 id="badges-title" className="font-display text-2xl font-extrabold tracking-[-0.02em]">
            Badges
          </h2>
          <span className="ml-auto text-sm text-muted">{badges.length} earned</span>
        </div>
        {badges.length === 0 ? (
          <p className="m-0 text-[15px] text-muted">None yet.</p>
        ) : (
          <ul
            aria-label={`${username}'s badges`}
            className="m-0 grid list-none grid-cols-[repeat(auto-fill,minmax(88px,1fr))] gap-x-2 gap-y-4 p-0"
          >
            {badges.map((b, i) => (
              <li key={b.badge} className="flex flex-col items-center gap-1.5 text-center">
                <span className="grid size-20 place-items-center">
                  <span className={cx("relative", TILTS[i % TILTS.length])}>
                    {/* biome-ignore lint/performance/noImgElement: small SVG artwork */}
                    <img
                      src={b.src}
                      alt={b.label}
                      width={Math.round(60 * b.scale)}
                      height={Math.round(60 * b.scale)}
                      className="sticker"
                    />
                    {b.yearTag && (
                      <span
                        aria-hidden="true"
                        className="absolute top-[67%] left-1/2 -translate-x-1/2 rounded-full border-2 border-sticker-edge bg-led px-1 py-px font-pixel text-[9px] leading-none text-win"
                      >
                        {b.yearTag}
                      </span>
                    )}
                  </span>
                </span>
                <span aria-hidden="true" className="text-[13px] leading-tight font-semibold">
                  {b.name}
                </span>
                <span aria-hidden="true" className="text-xs text-accent tabular-nums">
                  {b.status}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
