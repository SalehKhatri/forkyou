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
import { useEffect, useState } from "react";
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
import { FriendsDialog } from "../friends/friends-dialog";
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
 * Your profile: who you are, then your stats for the chosen range, bucketed by day in your time
 * zone. The server draws the first week in the zone saved for your badges (`firstWeek`); every
 * other range, and the week when there's no saved zone, is fetched here in the browser's zone,
 * and each range is kept once loaded. The all-time streak is the same for every range and costs a scan of your whole history, so it's
 * asked for until one answer brings it, and kept for the visit like the ranges are: code or pass
 * midnight with the page open, and a range fetched later shows a newer today than the streak.
 * Reloading brings both up to date.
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
                className="truncate font-display text-[clamp(34px,5vw,48px)] leading-none font-extrabold tracking-[-0.03em]"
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
              {friends && <FriendsDialog initial={friends} />}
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

      <Tabs value={range} onValueChange={(v) => setRange(v as StatsRange)}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="m-0 min-h-6 text-[15px] text-muted">
            {shown && (
              <>
                Showing <strong className="font-semibold text-fg">{shown.period}</strong>
                {shown.span && `, ${shown.span},`} in {shown.timeZone} time.
              </>
            )}
          </p>
          <TabList aria-label="Range">
            {STATS_RANGES.map((r) => (
              <Tab key={r} value={r}>
                {RANGE_LABEL[r]}
              </Tab>
            ))}
          </TabList>
        </div>

        <TabPanel value={range} aria-busy={!stats} className="mt-5.5 flex flex-col gap-5.5">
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
        </TabPanel>
      </Tabs>
      <EarnedToast unseen={badges.unseen} onDismiss={badges.clearUnseen} />
    </div>
  );
}

/** A light tile: its label, then the value and a note once stats have loaded. */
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

/** The share arrow from the Share design. */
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
