"use client";

import type { StatsRange } from "@forkyou/shared";
import { useId, useState } from "react";
import { cx } from "@/lib/cx";
import {
  buildDayChart,
  type DayRow,
  dayComment,
  PAGE_SIZE,
  pageCount,
  pageLabel,
  pageOf,
} from "@/lib/day-rows";
import { formatDuration } from "@/lib/format";
import { Ember } from "../ember";
import { LedPanel } from "../ui";

type DayByDayProps = {
  /** The stats API's days, oldest first. */
  days: Array<{ day: string; seconds: number }>;
  range: StatsRange;
  /** Today in the user's time zone, "2026-11-20". */
  today: string;
  /** The stats API's highlights, shown beside the rows. */
  dailyAverageSeconds: number;
  bestDaySeconds: number;
};

const LIGHT: Record<DayRow["tone"], string> = {
  today: "bg-led-accent shadow-[0_0_8px_rgb(34_211_238/0.6)]",
  best: "bg-win shadow-[0_0_8px_rgb(251_191_36/0.6)]",
  normal: "bg-led-accent/55",
};

const TIME: Record<DayRow["tone"], string> = {
  today: "glow-accent",
  best: "glow-win",
  normal: "text-led-fg/80",
};

/**
 * One row of lights per day (per month over a year), seven rows a page. Picking a row has Ember
 * compare it with your average.
 */
export function DayByDay({
  days,
  range,
  today,
  dailyAverageSeconds,
  bestDaySeconds,
}: DayByDayProps) {
  const chart = buildDayChart(days, range, today);
  const heading = useId();
  // The page and the picked row belong to a range: switching range starts again on the newest.
  const [view, setView] = useState<{ range: StatsRange; page: number; picked?: string }>({
    range,
    page: 0,
  });
  const current = view.range === range ? view : { range, page: 0 };
  const pages = pageCount(chart.rows);
  const page = Math.min(current.page, pages - 1);
  const rows = pageOf(chart.rows, page);
  const row =
    rows.find((r) => r.key === current.picked) ??
    rows.find((r) => r.tone === "best") ??
    rows.find((r) => r.tone === "today") ??
    rows[rows.length - 1];
  const unit = chart.group === "day" ? "30 minutes" : "10 hours";
  const what = chart.group === "day" ? "days" : "months";
  // By day, compare with the API's daily average, the one shown beside the rows.
  const byDay = chart.group === "day" ? { ...chart, averageSeconds: dailyAverageSeconds } : chart;
  const go = (to: number) => setView({ range, page: to });

  return (
    <section aria-labelledby={heading}>
      <LedPanel className="grid grid-cols-1 gap-x-8 gap-y-6 rounded-[28px] p-6.5 max-[359px]:px-4 lg:grid-cols-3">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 lg:col-span-3">
          <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
            <h2 id={heading} className="font-display text-[26px] font-extrabold tracking-[-0.02em]">
              Day by day
            </h2>
            <span className="text-sm text-led-muted">
              Each light is {unit}. Pick a {chart.group}.
            </span>
          </div>
          {/* Unseen when there's one page, so the header is as tall in every range and switching
              doesn't push the rows down. */}
          <span
            className={cx("flex gap-2", pages <= 1 && "invisible")}
            aria-hidden={pages <= 1 || undefined}
            inert={pages <= 1 || undefined}
          >
            <PageButton
              label={`Earlier ${what}`}
              disabled={page >= pages - 1}
              onClick={() => go(page + 1)}
              text="Earlier"
              side="earlier"
            />
            <PageButton
              label={`Later ${what}`}
              disabled={page === 0}
              onClick={() => go(page - 1)}
              text="Later"
              side="later"
            />
          </span>
        </div>

        <div className="flex min-w-0 flex-col gap-0.5 lg:col-span-2">
          {/* The rows show their dates; this tells screen readers which ones a page covers. */}
          <span aria-live="polite" className="sr-only">
            {pageLabel(rows, chart.group)}
          </span>
          {rows.map((r) => (
            <Row
              key={r.key}
              row={r}
              lights={chart.lights}
              pressed={r.key === row?.key}
              onPick={() => setView({ range, page, picked: r.key })}
            />
          ))}
          {/* Only when there are fewer than seven rows in all: they keep the panel's height. */}
          {Array.from({ length: PAGE_SIZE - rows.length }, (_, k) => (
            <div
              // biome-ignore lint/suspicious/noArrayIndexKey: blank, positional rows
              key={k}
              aria-hidden
              className="invisible"
            >
              <Row row={BLANK} lights={chart.lights} pressed={false} onPick={() => {}} />
            </div>
          ))}
          <div
            aria-hidden
            className="grid grid-cols-[64px_minmax(0,1fr)_76px] gap-3 px-2.5 pt-1.5 max-[359px]:grid-cols-[50px_minmax(0,1fr)_66px] max-[359px]:gap-2 max-[359px]:px-1.5 font-mono text-[11px] text-led-muted sm:grid-cols-[96px_minmax(0,1fr)_96px] sm:gap-3.5"
          >
            <span />
            <span className="flex justify-between">
              <span>0h</span>
              <span>{chart.fullLabel}</span>
            </span>
          </div>
        </div>

        <div className="flex min-w-0 flex-col justify-center gap-3.5">
          {row && (
            <Ember
              key={row.key}
              size={72}
              bubble="light"
              label="Ember"
              lines={[dayComment(row, byDay)]}
              className="items-start"
            />
          )}
          <dl className="m-0 grid grid-cols-2 gap-3">
            <div className="rounded-[14px] border border-led-line bg-led-raised px-3.5 py-3">
              <dt className="text-[13px] text-led-muted">Daily average</dt>
              <dd className="m-0 mt-1 font-display text-[22px] font-bold tracking-[-0.03em] tabular-nums">
                {formatDuration(dailyAverageSeconds)}
              </dd>
            </div>
            <div className="rounded-[14px] border border-led-line bg-led-raised px-3.5 py-3">
              <dt className="text-[13px] text-led-muted">Best day</dt>
              <dd className="m-0 mt-1 font-display text-[22px] font-bold tracking-[-0.03em] tabular-nums glow-win">
                {formatDuration(bestDaySeconds)}
              </dd>
            </div>
          </dl>
        </div>
      </LedPanel>
    </section>
  );
}

const BLANK: DayRow = {
  key: "",
  name: "–",
  sub: "–",
  label: "",
  seconds: 0,
  lit: 0,
  tone: "normal",
};

function Row({
  row: r,
  lights,
  pressed,
  onPick,
}: {
  row: DayRow;
  lights: number;
  pressed: boolean;
  onPick: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      aria-label={r.label}
      tabIndex={r.key ? undefined : -1}
      onClick={onPick}
      className="grid w-full cursor-pointer grid-cols-[64px_minmax(0,1fr)_76px] items-center gap-3 rounded-xl border border-transparent px-2.5 py-1.75 max-[359px]:grid-cols-[50px_minmax(0,1fr)_66px] max-[359px]:gap-2 max-[359px]:px-1.5 text-left transition-colors duration-150 hover:bg-led-raised focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-led-accent aria-pressed:border-led-line aria-pressed:bg-led-off/60 motion-reduce:transition-none sm:grid-cols-[96px_minmax(0,1fr)_96px] sm:gap-3.5"
    >
      <span className="flex flex-col leading-tight">
        <span
          className={cx(
            "text-[15px] font-semibold",
            r.tone === "today" ? "text-led-accent" : "text-led-fg",
          )}
        >
          {r.name}
        </span>
        <span className="font-mono text-xs text-led-muted">{r.sub}</span>
      </span>
      <span
        className="grid gap-0.5 sm:gap-1"
        style={{ gridTemplateColumns: `repeat(${lights}, minmax(0, 1fr))` }}
      >
        {Array.from({ length: lights }, (_, k) => (
          <span
            // biome-ignore lint/suspicious/noArrayIndexKey: lights are positional
            key={k}
            className={cx("h-4.5 rounded-[5px]", k < r.lit ? LIGHT[r.tone] : "bg-led-off")}
          />
        ))}
      </span>
      <span
        className={cx(
          // Sized with the time column: "123h 45m" stays on one line at every width.
          "text-right font-display text-lg font-bold tracking-[-0.03em] whitespace-nowrap tabular-nums max-[359px]:text-[15px]",
          TIME[r.tone],
        )}
      >
        {formatDuration(r.seconds)}
      </span>
    </button>
  );
}

function PageButton({
  label,
  text,
  side,
  disabled,
  onClick,
}: {
  label: string;
  text: string;
  side: "earlier" | "later";
  disabled: boolean;
  onClick: () => void;
}) {
  const arrow = (
    <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden>
      <path
        d={side === "earlier" ? "M15 6l-6 6 6 6" : "M9 6l6 6-6 6"}
        fill="none"
        stroke="currentColor"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
  return (
    <button
      type="button"
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-full border border-led-accent/50 bg-led-accent/10 px-4 text-sm font-semibold text-led-accent transition-colors duration-150 hover:bg-led-accent/20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-led-accent disabled:cursor-default disabled:border-led-line disabled:bg-transparent disabled:text-led-muted/60 motion-reduce:transition-none"
    >
      {side === "earlier" && arrow}
      {text}
      {side === "later" && arrow}
    </button>
  );
}

/**
 * The landing page's read-only Day by day: one week of rows, nothing to pick. Same rules and
 * lights as the profile's, so the two always look alike.
 */
export function DayByDayPreview({
  days,
  today,
}: {
  days: Array<{ day: string; seconds: number }>;
  today: string;
}) {
  const chart = buildDayChart(days, "7d", today);
  const heading = useId();
  return (
    <LedPanel
      aria-labelledby={heading}
      role="region"
      className="flex min-w-0 flex-col gap-1.5 rounded-3xl p-6"
    >
      <div className="mb-2 flex flex-wrap items-baseline justify-between gap-x-2">
        <h3 id={heading} className="font-display text-[22px] font-extrabold tracking-[-0.02em]">
          Day by day
        </h3>
        <span className="text-[13px] text-led-muted">Each light is 30 minutes</span>
      </div>
      <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
        {chart.rows.map((r) => (
          <li
            key={r.key}
            className="grid grid-cols-[64px_minmax(0,1fr)_64px] items-center gap-3 py-1 sm:grid-cols-[82px_minmax(0,1fr)_72px]"
          >
            <span
              className={cx(
                "text-sm font-semibold",
                r.tone === "today" ? "text-led-accent" : "text-led-fg",
              )}
            >
              {r.name}
            </span>
            <span
              aria-hidden
              className="grid gap-0.5 sm:gap-1"
              style={{ gridTemplateColumns: `repeat(${chart.lights}, minmax(0, 1fr))` }}
            >
              {Array.from({ length: chart.lights }, (_, k) => (
                <span
                  // biome-ignore lint/suspicious/noArrayIndexKey: lights are positional
                  key={k}
                  className={cx("h-4 rounded-[5px]", k < r.lit ? LIGHT[r.tone] : "bg-led-off")}
                />
              ))}
            </span>
            <span
              className={cx(
                "text-right font-display text-base font-bold tracking-[-0.03em] tabular-nums",
                TIME[r.tone],
              )}
            >
              {formatDuration(r.seconds)}
            </span>
          </li>
        ))}
      </ul>
    </LedPanel>
  );
}
