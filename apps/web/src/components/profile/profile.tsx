"use client";

import {
  type FriendsResponse,
  type LeaderboardEntry,
  type MeResponse,
  STATS_RANGES,
  type StatsRange,
  type StatsResponse,
  type StatsWithoutStreak,
} from "@forkyou/shared";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { api } from "@/lib/api.client";
import { cx } from "@/lib/cx";
import { formatDate, formatDuration } from "@/lib/format";
import {
  headerLines,
  RANGE_LABEL,
  type Rank,
  showing,
  TOTAL_LABEL,
  tileNotes,
} from "@/lib/profile";
import { earnedTiers } from "@/lib/row-editor";
import { mayBeLongestDay, shareNudge } from "@/lib/share-cards";
import { DayByDay } from "../charts/day-by-day";
import { Streak } from "../charts/streak-track";
import { WhenYouCode } from "../charts/when-you-code";
import { Ember } from "../ember";
import { FriendsLink } from "../friends/friends-link";
import { ShareDialog } from "../share/share-dialog";
import { ShareNudge } from "../share/share-nudge";
import {
  Avatar,
  Button,
  Card,
  LedPanel,
  Notice,
  Skeleton,
  Tab,
  TabList,
  TabPanel,
  Tabs,
} from "../ui";
import { BadgesCard, EarnedToast } from "./badges-card";
import { EditorsAndLines, Languages, Projects } from "./breakdowns";
import { useMyBadges } from "./use-my-badges";
import { YourRow } from "./your-row";

type ProfileProps = {
  me: Pick<
    MeResponse,
    | "username"
    | "name"
    | "avatarUrl"
    | "createdAt"
    | "leaderboardHidden"
    | "row"
    | "showMomentBadges"
    | "presenceLanguage"
  >;
  /** Your place on this week's board, from the server; null when you're not on it. */
  rank: Rank | null;
  /** Your entry on this week's board, and the board, for "Your row on the board". */
  entry: LeaderboardEntry | null;
  board: LeaderboardEntry[];
  /** Your friends and requests, for "3 friends" in the header; null if they didn't load. */
  friends: FriendsResponse | null;
  /**
   * Your last 7 days, fetched on the server in the zone saved for your badges, so the first view
   * renders complete. Null when no zone is saved yet or it didn't load: the browser fetches it.
   */
  firstWeek?: { timeZone: string; stats: StatsResponse } | null;
};

const tileLabel = "text-sm font-semibold";
// Notes change with the range ("Your daily average is …"). Two lines are always kept for them,
// so switching range never changes the tiles' height.
const tileNote = "m-0 min-h-[2lh] text-sm leading-snug";
const tileValue =
  "m-0 font-display text-[46px] leading-none font-bold tracking-[-0.03em] tabular-nums";

/**
 * Your stats for the chosen range, by day in your time zone. Every range but the server's first
 * week is fetched in the browser's zone and kept for the visit; reloading brings it up to date.
 */
export function Profile({ me, rank, entry, board, friends, firstWeek = null }: ProfileProps) {
  const [range, setRange] = useState<StatsRange>("7d");
  const [loaded, setLoaded] = useState<Partial<Record<StatsRange, StatsWithoutStreak>>>(() => {
    if (!firstWeek) return {};
    const { streak: _, ...week } = firstWeek.stats;
    return { "7d": week };
  });
  const [streak, setStreak] = useState<StatsResponse["streak"] | null>(
    firstWeek?.stats.streak ?? null,
  );
  const [error, setError] = useState<string | null>(null);
  const [timeZone, setTimeZone] = useState(firstWeek?.timeZone ?? "UTC");
  // The server drew your first week in your saved zone. If this browser is somewhere else (you're
  // travelling), its days are a few hours off: fetch the week in the browser's zone, and keep the
  // server's on screen until it arrives rather than flashing skeletons. Checked once, on the first
  // render's zone: a refresh that brings a new `firstWeek` doesn't reset what's loaded.
  const [savedZone] = useState(firstWeek?.timeZone ?? null);
  useEffect(() => {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (savedZone === null || tz === savedZone) return;
    let cancelled = false;
    setTimeZone(tz);
    api<StatsResponse>(`/v1/me/stats?range=7d&tz=${encodeURIComponent(tz)}`)
      .then(({ streak: got, ...week }) => {
        if (cancelled) return;
        setLoaded((all) => ({ ...all, "7d": week }));
        setStreak(got);
      })
      .catch((e: Error) => {
        if (!cancelled) setError(e.message);
      });
    return () => {
      cancelled = true;
    };
  }, [savedZone]);
  const forRange = loaded[range];
  const stats: StatsResponse | undefined = forRange && streak ? { ...forRange, streak } : undefined;
  const badges = useMyBadges();

  useEffect(() => {
    if (loaded[range]) return;
    let cancelled = false;
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    setTimeZone(tz);
    setError(null);
    // The all-time streak is the same for every range and scans your whole history, so it's asked
    // for until one answer brings it, then kept: past midnight, a range fetched later can show a
    // newer today than the streak.
    const skip = streak ? "&streak=false" : "";
    api<StatsWithoutStreak & Partial<Pick<StatsResponse, "streak">>>(
      `/v1/me/stats?range=${range}&tz=${encodeURIComponent(tz)}${skip}`,
    )
      .then(({ streak: got, ...s }) => {
        if (cancelled) return;
        setLoaded((all) => ({ ...all, [range]: s }));
        if (got) setStreak(got);
      })
      .catch((e: Error) => {
        if (!cancelled) setError(e.message);
      });
    return () => {
      cancelled = true;
    };
  }, [range, loaded, streak]);

  // A new longest day is worth a nudge. The year is fetched only when today could be it (the best
  // of the week), and kept, so the Year tab doesn't fetch it again.
  const week7 = loaded["7d"];
  const week: StatsResponse | undefined = week7 && streak ? { ...week7, streak } : undefined;
  const checkYear = week !== undefined && mayBeLongestDay(week) && !loaded["365d"];
  useEffect(() => {
    if (!checkYear) return;
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    // The week's answer brought the streak already.
    api<StatsWithoutStreak>(`/v1/me/stats?range=365d&tz=${encodeURIComponent(tz)}&streak=false`)
      .then((s) => setLoaded((all) => ({ ...all, "365d": all["365d"] ?? s })))
      .catch(() => {
        // Only the nudge needs it here; the Year tab asks again and shows its own error.
      });
  }, [checkYear]);
  const nudge = week ? shareNudge({ week, year: loaded["365d"], unseen: badges.earnedNow }) : null;

  const notes = stats ? tileNotes(stats, rank, me.leaderboardHidden) : null;
  const today = stats?.days[stats.days.length - 1];
  const shown = stats ? showing(range, stats.days, timeZone) : null;

  return (
    <div className="flex flex-col gap-5.5">
      <Card
        aria-labelledby="profile-name"
        className="grid items-center gap-x-10 gap-y-6 p-6.5 lg:grid-cols-2"
      >
        <div className="flex min-w-0 items-center gap-5">
          <span className="shrink-0 rounded-full border-4 border-surface shadow-[0_0_0_1px_var(--border),0_10px_24px_-12px_rgb(12_17_22/0.35)]">
            <Avatar src={me.avatarUrl} name={me.username} size={80} />
          </span>
          <div className="flex min-w-0 flex-col gap-2">
            <div className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-2">
              <h1
                id="profile-name"
                className={cx(
                  "font-display leading-tight font-extrabold tracking-[-0.03em] [overflow-wrap:anywhere] sm:truncate sm:text-[clamp(34px,5vw,48px)] sm:leading-none",
                  // On a phone a long name gets a smaller size, so it wraps onto two lines, not three.
                  me.username.length > 12
                    ? "text-[clamp(20px,6vw,34px)]"
                    : "text-[clamp(26px,7.5vw,34px)]",
                )}
              >
                {me.username}
              </h1>
              <ShareDialog
                trigger={
                  <Button size="sm" aria-label="Share your stats">
                    <ShareIcon />
                    Share
                  </Button>
                }
              />
            </div>
            <p className="m-0 flex flex-wrap gap-x-3 gap-y-1 text-[15px] text-muted">
              {rank && <span>#{rank.rank} this week</span>}
              <span>Coding since {formatDate(me.createdAt)}</span>
              {friends && (
                <FriendsLink friends={friends.friends.length} asking={friends.incoming.length} />
              )}
            </p>
          </div>
        </div>
        <div className="min-w-0">
          {stats ? (
            <Ember
              key={range}
              size={104}
              label="Ask Ember for something else"
              lines={headerLines(me.username, stats, rank)}
            />
          ) : (
            <div className="flex items-center gap-3">
              <Skeleton className="size-26 rounded-full" />
              <Skeleton className="h-16 max-w-88 flex-1 rounded-[18px]" />
            </div>
          )}
        </div>
      </Card>

      {nudge && <ShareNudge nudge={nudge} />}

      {/* `contents`: the bar and the panel are spaced like the rest of the profile. */}
      <Tabs value={range} onValueChange={(v) => setRange(v as StatsRange)} className="contents">
        <RangeBar>
          <TabList aria-label="Range">
            {STATS_RANGES.map((r) => (
              <Tab key={r} value={r}>
                {RANGE_LABEL[r]}
              </Tab>
            ))}
          </TabList>
        </RangeBar>

        <TabPanel value={range} aria-busy={!stats} className="flex flex-col gap-5.5">
          <p className="m-0 min-h-6 text-[15px] text-muted">
            {shown && (
              <>
                Showing <strong className="font-semibold text-fg">{shown.period}</strong>
                {shown.span && `, ${shown.span},`} in {shown.timeZone} time.
              </>
            )}
          </p>
          {error && (
            <Notice tone="danger" role="alert">
              Your stats didn't load: {error}
            </Notice>
          )}

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <LedPanel className="flex flex-col gap-2 rounded-3xl p-5.5">
              <h2 className={cx(tileLabel, "text-led-muted")}>Today</h2>
              {notes ? (
                <>
                  <p className={cx(tileValue, "glow-accent")}>{formatDuration(notes.today)}</p>
                  <p className={cx(tileNote, "text-led-muted")}>{notes.todayNote}</p>
                </>
              ) : (
                <TileSkeleton dark />
              )}
            </LedPanel>
            <Tile
              label={TOTAL_LABEL[range]}
              value={stats && formatDuration(stats.totalSeconds)}
              note={notes?.totalNote}
            />
            <Tile
              label="Streak"
              value={
                stats && (stats.streak.current === 1 ? "1 day" : `${stats.streak.current} days`)
              }
              note={notes?.streakNote}
              valueClass="text-win-text"
            />
            <Tile
              label="Rank this week"
              value={stats && (rank ? `#${rank.rank}` : "—")}
              note={notes?.rankNote}
              valueClass="text-accent"
            />
          </div>

          {stats && today ? (
            <>
              <DayByDay
                days={stats.days}
                range={range}
                today={today.day}
                dailyAverageSeconds={stats.highlights.dailyAverageSeconds}
                bestDaySeconds={stats.highlights.bestDay?.seconds ?? 0}
              />
              <WhenYouCode heatmap={stats.heatmap} range={range} />
              <Streak streak={stats.streak} codedToday={today.seconds > 0} today={today.day} />
              <div className="grid gap-4 lg:grid-cols-3">
                <Languages languages={stats.languages} />
                <Projects projects={stats.projects} />
                <EditorsAndLines editors={stats.editors} lines={stats.lines} />
              </div>
            </>
          ) : (
            !error && (
              <>
                <Skeleton className="h-110 rounded-[28px]" />
                <Skeleton className="h-90 rounded-[28px]" />
              </>
            )
          )}

          {/* Last: badges don't change with the range, so they don't sit between it and its charts. */}
          <BadgesCard
            data={badges.data}
            error={badges.error}
            aside={
              <YourRow
                me={me}
                entry={entry}
                board={board}
                tiers={badges.data ? earnedTiers(badges.data) : null}
              />
            }
          />
        </TabPanel>
      </Tabs>
      <EarnedToast unseen={badges.unseen} onDismiss={badges.clearUnseen} />
    </div>
  );
}

type Place = "inline" | "floating" | "leaving";

/**
 * The range tabs, in place above the stats. Once they scroll off the top, the same tabs float at
 * the bottom centre, where they cover only what's coming, never the heading you're reading. The
 * bar keeps its height, so nothing jumps.
 */
function RangeBar({ children }: { children: ReactNode }) {
  const bar = useRef<HTMLDivElement>(null);
  const [place, setPlace] = useState<Place>("inline");
  useEffect(() => {
    const el = bar.current;
    if (!el) return;
    let leaving: ReturnType<typeof setTimeout> | undefined;
    let frame = 0;
    let now: Place = "inline";
    // Read on every scroll, not by an IntersectionObserver: a jump from above the bar to below it
    // (End, a scrollbar drag, Back restoring the scroll) never changes whether it's on screen.
    const go = (next: Place) => {
      now = next;
      setPlace(next);
    };
    const update = () => {
      frame = 0;
      const off = el.getBoundingClientRect().bottom < 0;
      if (off) {
        clearTimeout(leaving);
        if (now !== "floating") go("floating");
        return;
      }
      if (now !== "floating") return;
      // Coming back into place it sinks away first, rather than vanishing in one frame.
      if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return go("inline");
      go("leaving");
      leaving = setTimeout(() => go("inline"), LEAVE_MS);
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    return () => {
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      cancelAnimationFrame(frame);
      clearTimeout(leaving);
    };
  }, []);
  return (
    <div
      ref={bar}
      data-range-bar
      data-floating={place === "inline" ? undefined : ""}
      data-leaving={place === "leaving" ? "" : undefined}
      // Holds the tabs' height (44 px on a phone), so nothing jumps when they float.
      className="group min-h-18.5 py-2.5 sm:min-h-17.5"
    >
      <div className="group-data-floating:fixed group-data-floating:bottom-[max(1rem,env(safe-area-inset-bottom))] group-data-floating:left-1/2 group-data-floating:z-40 group-data-floating:w-max group-data-floating:-translate-x-1/2 group-data-floating:motion-safe:animate-[range-rise_240ms_cubic-bezier(0.2,0.8,0.2,1)_both] group-data-leaving:motion-safe:animate-[range-sink_160ms_ease-in_both] group-data-floating:[&_[role=tablist]]:shadow-[0_14px_34px_-10px_rgb(12_17_22/0.5),0_2px_6px_-2px_rgb(12_17_22/0.25)]">
        {children}
      </div>
    </div>
  );
}

/** A little longer than the 160 ms sink, so it's off screen before it drops back into place. */
const LEAVE_MS = 200;

function Tile({
  label,
  value,
  note,
  valueClass,
}: {
  label: string;
  value: string | undefined;
  note: string | undefined;
  valueClass?: string;
}) {
  return (
    <Card className="flex flex-col gap-2 rounded-3xl p-5.5">
      <h2 className={cx(tileLabel, "text-muted")}>{label}</h2>
      {value === undefined ? (
        <TileSkeleton />
      ) : (
        <>
          <p className={cx(tileValue, valueClass)}>{value}</p>
          <p className={cx(tileNote, "text-muted")}>{note}</p>
        </>
      )}
    </Card>
  );
}

function TileSkeleton({ dark = false }: { dark?: boolean }) {
  const tone = dark ? "bg-led-off" : undefined;
  return (
    <>
      <Skeleton className={cx("h-11.5 w-32", tone)} />
      <span className={cx(tileNote, "flex flex-col justify-center gap-1.5")}>
        <Skeleton className={cx("h-3.5 w-44", tone)} />
        <Skeleton className={cx("h-3.5 w-28", tone)} />
      </span>
    </>
  );
}

function ShareIcon() {
  return (
    <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24">
      <path
        d="M12 15V4M7.5 8.5L12 4l4.5 4.5M5 13v5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
