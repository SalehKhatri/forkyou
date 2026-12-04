"use client";

import type { StatsRange } from "@forkyou/shared";
import { useId, useState } from "react";
import { cx } from "@/lib/cx";
import { buildDayChart, type DayRow, dayComment } from "@/lib/day-rows";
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
 * "Day by day": one row of lights per day (per month in the year view), today in cyan and the
 * best in amber. Picking a row has Ember compare it with your average.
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
  const fallback =
    chart.rows.find((r) => r.tone === "best")?.key ?? chart.rows[chart.rows.length - 1]?.key;
  const [picked, setPicked] = useState<string | undefined>(undefined);
  const row = chart.rows.find((r) => r.key === (picked ?? fallback));
  const unit = chart.byMonth ? "10 hours" : "30 minutes";
  // By day, compare with the API's daily average, the one shown beside the rows.
  const byDay = chart.byMonth ? chart : { ...chart, averageSeconds: dailyAverageSeconds };

  return (
    <section aria-labelledby={heading}>
      <LedPanel className="grid grid-cols-1 gap-x-8 gap-y-6 rounded-[28px] p-6.5 lg:grid-cols-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2 lg:col-span-3">
          <h2 id={heading} className="font-display text-[26px] font-extrabold tracking-[-0.02em]">
            Day by day
          </h2>
          <span className="text-sm text-led-muted">
            Each light is {unit}. Pick a {chart.byMonth ? "month" : "day"}.
          </span>
        </div>

        <div className="flex min-w-0 flex-col gap-0.5 lg:col-span-2">
          {chart.rows.map((r) => (
            <button
              key={r.key}
              type="button"
              aria-pressed={r.key === row?.key}
              aria-label={r.label}
              onClick={() => setPicked(r.key)}
              className="grid w-full cursor-pointer grid-cols-[64px_minmax(0,1fr)_64px] items-center gap-3 rounded-xl border border-transparent px-2.5 py-1.75 text-left transition-colors duration-150 hover:bg-led-raised focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-led-accent aria-pressed:border-led-line aria-pressed:bg-led-off/60 motion-reduce:transition-none sm:grid-cols-[96px_minmax(0,1fr)_84px] sm:gap-3.5"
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
                style={{ gridTemplateColumns: `repeat(${chart.lights}, minmax(0, 1fr))` }}
              >
                {Array.from({ length: chart.lights }, (_, k) => (
                  <span
                    // biome-ignore lint/suspicious/noArrayIndexKey: lights are positional
                    key={k}
                    className={cx("h-4.5 rounded-[5px]", k < r.lit ? LIGHT[r.tone] : "bg-led-off")}
                  />
                ))}
              </span>
              <span
                className={cx(
                  "text-right font-display text-lg font-bold tracking-[-0.03em] tabular-nums",
                  TIME[r.tone],
                )}
              >
                {formatDuration(r.seconds)}
              </span>
            </button>
          ))}
          <div
            aria-hidden
            className="grid grid-cols-[64px_minmax(0,1fr)_64px] gap-3 px-2.5 pt-1.5 font-mono text-[11px] text-led-muted sm:grid-cols-[96px_minmax(0,1fr)_84px] sm:gap-3.5"
          >
            <span />
            <span className="flex justify-between">
              <span>0h</span>
              <span>{chart.fullLabel}</span>
            </span>
          </div>
        </div>

        <div
          className={cx(
            "flex min-w-0 flex-col gap-3.5",
            // Beside a long list, keep Ember and the numbers in view while you scroll.
            chart.rows.length > 7 ? "lg:sticky lg:top-24 lg:self-start" : "justify-center",
          )}
        >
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
