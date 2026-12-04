"use client";

import type { StatsRange } from "@forkyou/shared";
import { useState } from "react";
import { DayByDay } from "@/components/charts/day-by-day";
import { Streak } from "@/components/charts/streak-track";
import { WhenYouCode } from "@/components/charts/when-you-code";
import { cx } from "@/lib/cx";

const TODAY = "2026-11-20";
const MIN = 60;

/** `n` days ending today, oldest first, with fixed made-up minutes so the page never changes. */
function sampleDays(n: number) {
  const pattern = [95, 18, 0, 210, 260, 372, 134, 45, 0, 160, 220, 300, 80, 190];
  const end = Date.UTC(2026, 10, 20);
  return Array.from({ length: n }, (_, k) => ({
    day: new Date(end - (n - 1 - k) * 86_400_000).toISOString().slice(0, 10),
    seconds: (pattern[(k + 14 - (n % 14)) % 14] ?? 0) * MIN,
  }));
}

/** Weekday afternoons, some evenings, a little at night: the profile design's sample week. */
function sampleHeat(weeks: number) {
  return Array.from({ length: 7 }, (_, d) =>
    Array.from({ length: 24 }, (_, h) => {
      const work = h >= 10 && h < 18 ? 1 : h >= 20 && h < 23 ? 0.5 : 0;
      const day = d >= 1 && d <= 3 ? 1 : d >= 5 ? 0.3 : 0.7;
      return Math.round(weeks * 60 * MIN * work * day * (0.6 + 0.4 * (((d * 7 + h * 3) % 5) / 4)));
    }),
  );
}

const RANGES: Array<{ range: StatsRange; label: string; days: number; weeks: number }> = [
  { range: "7d", label: "7 days", days: 7, weeks: 1 },
  { range: "30d", label: "30 days", days: 30, weeks: 30 / 7 },
  { range: "365d", label: "Year", days: 365, weeks: 365 / 7 },
];

/** The profile charts with sample data, in one theme. */
export function ChartSamples({ theme }: { theme: "light" | "dark" }) {
  const [pick, setPick] = useState(0);
  const r = RANGES[pick] ?? RANGES[0];
  if (!r) return null;
  const days = sampleDays(r.days);
  const total = days.reduce((sum, d) => sum + d.seconds, 0);
  const active = days.filter((d) => d.seconds > 0);

  return (
    <div
      data-theme={theme}
      className="flex min-w-0 flex-col gap-6 rounded-panel border border-border bg-bg p-6 text-fg"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-mono text-xs text-muted uppercase">Charts, {theme}</h2>
        <div className="flex gap-1 rounded-full bg-surface-2 p-1">
          {RANGES.map((x, k) => (
            <button
              key={x.range}
              type="button"
              aria-pressed={k === pick}
              onClick={() => setPick(k)}
              className={cx(
                "cursor-pointer rounded-full px-3.5 py-1.5 text-sm",
                k === pick ? "bg-fg font-semibold text-bg" : "text-muted",
              )}
            >
              {x.label}
            </button>
          ))}
        </div>
      </div>
      <DayByDay
        days={days}
        range={r.range}
        today={TODAY}
        dailyAverageSeconds={active.length ? Math.round(total / active.length) : 0}
        bestDaySeconds={Math.max(...days.map((d) => d.seconds))}
      />
      <WhenYouCode heatmap={sampleHeat(r.weeks)} range={r.range} />
      <Streak streak={{ current: 12, longest: 19 }} codedToday today={TODAY} />
      <Streak streak={{ current: 23, longest: 23 }} codedToday={false} today={TODAY} />
      <Streak streak={{ current: 0, longest: 0 }} codedToday={false} today={TODAY} />
    </div>
  );
}
