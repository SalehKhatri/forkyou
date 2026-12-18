"use client";

import { useEffect, useId, useRef } from "react";
import { cx } from "@/lib/cx";
import type { EmberLine } from "@/lib/ember";
import { buildPublicStreakTrack, buildStreakTrack, type StreakTrack } from "@/lib/streak-track";
import { Ember } from "../ember";
import { Card } from "../ui";

type StreakProps = {
  /** The stats API's streak. */
  streak: { current: number; longest: number };
  /** Whether today has any time yet: a streak still counts before you've coded today. */
  codedToday: boolean;
  /** Today in the user's time zone, "2026-11-20". */
  today: string;
};

function days(n: number) {
  return n === 1 ? "1 day" : `${n} days`;
}

/**
 * The streak card: the current streak, and a track of flames running to today, then a ghost
 * run to your record so there's something to race.
 */
export function Streak({ streak, codedToday, today }: StreakProps) {
  const track = buildStreakTrack(streak, codedToday, today);
  const heading = useId();
  const longest = Math.max(streak.longest, streak.current);

  return (
    <Card aria-labelledby={heading} className="flex flex-col gap-2 p-7">
      <div className="flex flex-wrap items-center justify-between gap-x-10 gap-y-5">
        <div className="flex items-center gap-4.5">
          {/* biome-ignore lint/performance/noImgElement: a small SVG sticker */}
          <img
            src="/brand/streak-flame.svg"
            alt=""
            width={84}
            height={84}
            className={cx("sticker size-16 sm:size-21", streak.current > 0 && "flame-flicker")}
          />
          <div className="flex flex-col gap-1">
            <h2 id={heading} className="text-sm font-semibold text-muted">
              Streak
            </h2>
            <p className="m-0 font-display text-5xl leading-[0.95] whitespace-nowrap sm:text-6xl font-bold tracking-[-0.03em] text-win-text tabular-nums">
              {days(streak.current)}
            </p>
            <p className="m-0 text-[15px] text-fg/80">{track.next}</p>
          </div>
        </div>
        {/* On a phone the track scrolls, so she speaks here instead of over today's flame. */}
        <div className="sm:hidden">
          <Ember size={56} label="Ember" lines={[track.ember]} />
        </div>
        <dl className="m-0 flex flex-wrap gap-3">
          {track.started && (
            <div className="min-w-32 rounded-2xl sm:min-w-35 border border-border bg-surface-2 px-4 py-3">
              <dt className="text-[13px] text-muted">Started</dt>
              <dd className="m-0 mt-1 font-display text-[22px] font-bold tracking-[-0.03em] tabular-nums">
                {track.started}
              </dd>
            </div>
          )}
          <div className="min-w-32 rounded-2xl sm:min-w-35 border border-border bg-surface-2 px-4 py-3">
            <dt className="text-[13px] text-muted">Longest</dt>
            <dd className="m-0 mt-1 font-display text-[22px] font-bold tracking-[-0.03em] tabular-nums">
              {days(longest)}
            </dd>
          </div>
        </dl>
      </div>

      <Track track={track} current={streak.current} longest={longest} ember={track.ember} />
    </Card>
  );
}

/**
 * The track itself, shared by the profile's streak card and the landing page's preview: lit
 * flames to today, the ghost run to your record and its pill. `ember` puts her over today, saying
 * that line. Without `today` (someone else's public streak) nothing marks the last flame.
 */
function Track({
  track,
  current,
  longest,
  ember,
  today = true,
}: {
  track: Pick<StreakTrack, "slots" | "todaySlot" | "ticks" | "label">;
  current: number;
  longest: number;
  ember?: EmberLine;
  today?: boolean;
}) {
  const scroller = useRef<HTMLDivElement>(null);
  const count = track.slots.length;
  // The bar runs between the first and last slots' centres.
  const pct = (slot: number) => (count > 1 ? (slot / (count - 1)) * 100 : 0);
  const litTo = current > 0 ? pct(track.todaySlot) : 0;
  const recordSlot = track.slots.findIndex((s) => s.state === "record");
  const ghostTo = recordSlot > track.todaySlot ? pct(recordSlot) : litTo;
  // Her bubble opens towards the side with more room.
  const bubbleLeft = track.todaySlot > count / 2;

  // On a narrow screen the track scrolls; open it on today rather than on day 1.
  useEffect(() => {
    const el = scroller.current;
    const mark = el?.querySelector<HTMLElement>("[data-today]");
    if (el && mark) el.scrollLeft = mark.offsetLeft + mark.offsetWidth / 2 - el.clientWidth / 2;
  }, []);

  return (
    <div ref={scroller} role="img" aria-label={track.label} className="relative overflow-x-auto">
      <div
        className={cx(
          "grid items-end",
          ember
            ? "min-w-190 grid-rows-[36px_44px_22px] px-7 sm:grid-rows-[132px_44px_22px]"
            : today
              ? "min-w-170 grid-rows-[30px_40px_22px] px-6"
              : "grid-rows-[0_40px_22px] px-3 sm:px-6",
        )}
        style={{ gridTemplateColumns: `repeat(${count}, minmax(0, 1fr))` }}
      >
        <div
          data-today
          className="relative row-start-1 flex flex-col items-center gap-1 justify-self-center pb-2 whitespace-nowrap"
          style={{ gridColumn: track.todaySlot + 1 }}
        >
          {ember && (
            <div className="hidden sm:block">
              <Ember
                size={66}
                label="Ember"
                lines={[ember]}
                side={bubbleLeft ? "left" : "right"}
                className={cx(
                  "absolute bottom-7 w-max whitespace-normal",
                  bubbleLeft ? "right-[calc(50%-33px)]" : "left-[calc(50%-33px)]",
                )}
              />
            </div>
          )}
          {today && <span className="text-[13px] font-semibold text-win-text">Today</span>}
        </div>

        <div
          aria-hidden
          className="col-span-full row-start-2 h-2.5 self-center rounded-full bg-surface-2"
          style={{
            marginInline: `${50 / count}%`,
            backgroundImage: `linear-gradient(90deg, var(--win) 0 ${litTo}%, transparent ${litTo}%), repeating-linear-gradient(135deg, color-mix(in srgb, var(--win) 45%, transparent) 0 5px, var(--win-soft) 5px 10px)`,
            backgroundSize: `100% 100%, ${ghostTo}% 100%`,
            backgroundRepeat: "no-repeat",
          }}
        />

        {track.slots.map((s, k) => (
          <span
            key={s.day}
            className={cx(
              "row-start-2 grid place-items-center self-center",
              // The pill starts at its slot and runs right, over empty slots, not flames.
              s.state === "record" ? "-ml-1 w-max justify-self-start" : "justify-self-center",
            )}
            style={{ gridColumn: k + 1 }}
          >
            {s.state === "lit" && (
              // biome-ignore lint/performance/noImgElement: a small SVG sticker
              <img
                src="/brand/streak-flame.svg"
                alt=""
                width={16 + Math.round((k * 42) / count)}
                height={16 + Math.round((k * 42) / count)}
                className={cx(today && k === track.todaySlot && "flame-flicker")}
              />
            )}
            {s.state === "ghost" && (
              // biome-ignore lint/performance/noImgElement: a small SVG sticker
              <img src="/brand/streak-flame-ghost.svg" alt="" width={20} height={20} />
            )}
            {s.state === "record" && (
              <span className="relative z-10 inline-flex items-center gap-1.5 rounded-full bg-led px-3 py-1.5 text-[13px] font-bold whitespace-nowrap text-win shadow-[0_0_0_3px_var(--surface)]">
                {/* biome-ignore lint/performance/noImgElement: a small SVG sticker */}
                <img src="/brand/streak-flame.svg" alt="" width={14} height={14} />
                Record: {days(longest)}
              </span>
            )}
            {s.state === "off" && (
              <span className="size-2.5 rounded-full border-2 border-border bg-surface" />
            )}
          </span>
        ))}

        {track.ticks.map((t) => (
          <span
            key={t.slot}
            className="row-start-3 justify-self-center text-xs text-muted tabular-nums"
            style={{ gridColumn: t.slot + 1 }}
          >
            {t.day}
          </span>
        ))}
      </div>
    </div>
  );
}

/** The landing page's streak: the number and Ember's line in one row, then the track. */
export function StreakPreview({
  streak,
  today,
}: {
  streak: { current: number; longest: number };
  today: string;
}) {
  const track = buildStreakTrack(streak, true, today);
  const heading = useId();
  return (
    <Card aria-labelledby={heading} className="flex flex-col gap-2.5 px-6.5 py-6">
      <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1.5">
        <h3 id={heading} className="text-[15px] font-semibold text-muted">
          Streak
        </h3>
        <span className="font-display text-[40px] leading-none font-bold tracking-[-0.03em] text-win-text tabular-nums">
          {days(streak.current)}
        </span>
        <span className="text-[15px] text-fg/80">{track.ember.text}</span>
      </div>
      <Track
        track={track}
        current={streak.current}
        longest={Math.max(streak.longest, streak.current)}
      />
    </Card>
  );
}

/**
 * Someone's streak on their public profile (ADR 0012): the number of days in a row and that many
 * lit flames. Only the number is public, so there's no record, start date or "today" here.
 */
export function PublicStreak({ username, streak }: { username: string; streak: number }) {
  const track = buildPublicStreakTrack(streak, username);
  const heading = useId();
  return (
    <Card aria-labelledby={heading} className="flex flex-col gap-3 px-6.5 py-6">
      <div className="flex items-center gap-4">
        {/* biome-ignore lint/performance/noImgElement: a small SVG sticker */}
        <img
          src={streak > 0 ? "/brand/streak-flame.svg" : "/brand/streak-flame-ghost.svg"}
          alt=""
          width={64}
          height={64}
          className="sticker size-14"
        />
        <div className="flex flex-col gap-1">
          <h2 id={heading} className="text-sm font-semibold text-muted">
            Streak
          </h2>
          {/* Amber is for a win; no streak right now isn't one. */}
          <p
            className={cx(
              "m-0 font-display text-[40px] leading-none font-bold tracking-[-0.03em] tabular-nums",
              streak > 0 ? "text-win-text" : "text-muted",
            )}
          >
            {days(streak)}
          </p>
        </div>
      </div>
      {streak > 0 && <Track track={track} current={streak} longest={streak} today={false} />}
    </Card>
  );
}
