"use client";

import type { StatsRange } from "@forkyou/shared";
import { type KeyboardEvent, useEffect, useId, useRef, useState } from "react";
import { cx } from "@/lib/cx";
import { formatDuration } from "@/lib/format";
import {
  buildHeatmap,
  busiestCell,
  DAY_PARTS,
  type DayPart,
  findPeak,
  HEAT_DAYS,
  HOUR_LABELS,
  peakComment,
} from "@/lib/heatmap";
import { Ember } from "../ember";
import { LedPanel } from "../ui";

type WhenYouCodeProps = {
  /** The stats API's heatmap: 7 rows, Monday first, of 24 hours of seconds. */
  heatmap: number[][];
  range: StatsRange;
};

const PART_STYLE: Record<DayPart, { bg: string; icon: string }> = {
  Night: { bg: "bg-led-night/15", icon: "M19.5 14.5A8 8 0 1 1 9.5 4.5a6.5 6.5 0 0 0 10 10z" },
  Morning: { bg: "bg-win/10", icon: "M4 18h16M12 6v4M6 12l2 2M18 12l-2 2" },
  Afternoon: {
    bg: "bg-led-accent/10",
    icon: "M12 3v2M12 19v2M3 12h2M19 12h2M12 8a4 4 0 1 0 0 8a4 4 0 1 0 0-8",
  },
  Evening: { bg: "bg-led-evening/12", icon: "M4 18h16M7 14a5 5 0 0 1 10 0" },
};

const GRID = "grid grid-cols-[44px_repeat(24,minmax(0,1fr))] items-center gap-1";

function cellStyle(level: number) {
  if (level === 0) return undefined;
  return {
    backgroundColor: `color-mix(in srgb, var(--led-accent) ${Math.round(20 + level * 80)}%, transparent)`,
  };
}

/**
 * A week of hours in the user's time zone. Picking a cell reads out its time; arrow keys move
 * between cells.
 */
export function WhenYouCode({ heatmap, range }: WhenYouCodeProps) {
  const cells = buildHeatmap(heatmap, range);
  const busiest = busiestCell(cells);
  const heading = useId();
  const [picked, setPicked] = useState<{ day: number; hour: number }>(
    busiest ? { day: busiest.day, hour: busiest.hour } : { day: 0, hour: 9 },
  );
  const grid = useRef<HTMLDivElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  // Set after mount: the server renders in its own time zone, the stats are in the browser's.
  const [now, setNow] = useState<{ day: number; hour: number } | null>(null);
  useEffect(() => {
    const tick = () => {
      const d = new Date();
      const day = (d.getDay() + 6) % 7;
      const hour = d.getHours();
      setNow((was) => (was?.day === day && was.hour === hour ? was : { day, hour }));
    };
    tick();
    const timer = setInterval(tick, 60_000);
    return () => clearInterval(timer);
  }, []);

  // On a narrow screen the hours scroll; open them on the busiest hour, not midnight. Only once:
  // picking later must not jump the scroll.
  useEffect(() => {
    const el = scroller.current;
    const on = el?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (el && on) el.scrollLeft = on.offsetLeft + on.offsetWidth / 2 - el.clientWidth / 2;
  }, []);
  const cell = cells[picked.day]?.[picked.hour];

  function move(event: KeyboardEvent, day: number, hour: number) {
    const step: Record<string, [number, number]> = {
      ArrowLeft: [0, -1],
      ArrowRight: [0, 1],
      ArrowUp: [-1, 0],
      ArrowDown: [1, 0],
    };
    let next: { day: number; hour: number } | undefined;
    const delta = step[event.key];
    if (delta) {
      next = {
        day: Math.min(6, Math.max(0, day + delta[0])),
        hour: Math.min(23, Math.max(0, hour + delta[1])),
      };
    } else if (event.key === "Home") {
      next = { day, hour: 0 };
    } else if (event.key === "End") {
      next = { day, hour: 23 };
    }
    if (!next) return;
    event.preventDefault();
    setPicked(next);
    grid.current
      ?.querySelector<HTMLButtonElement>(`[data-cell="${next.day}-${next.hour}"]`)
      ?.focus();
  }

  return (
    <section aria-labelledby={heading}>
      <LedPanel className="flex flex-col gap-4 rounded-[28px] p-6.5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id={heading} className="font-display text-[26px] font-extrabold tracking-[-0.02em]">
            When you code
          </h2>
          <span className="text-sm text-led-muted">Your time zone. Pick an hour to see it.</span>
        </div>

        <div className="grid grid-cols-1 items-start gap-x-8 gap-y-5 lg:grid-cols-4">
          <div ref={scroller} className="relative min-w-0 overflow-x-auto lg:col-span-3">
            <div className="flex min-w-170 flex-col gap-1 p-0.5">
              <div aria-hidden className={cx(GRID, "text-xs font-semibold text-led-fg/80")}>
                <span />
                {DAY_PARTS.map((p) => (
                  <span
                    key={p.name}
                    className={cx(
                      "col-span-6 flex items-center gap-1.5 rounded-lg px-2 py-1",
                      PART_STYLE[p.name].bg,
                    )}
                  >
                    <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden>
                      <path
                        d={PART_STYLE[p.name].icon}
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                      />
                    </svg>
                    {p.name}
                  </span>
                ))}
              </div>
              <div aria-hidden className={cx(GRID, "font-mono text-[11px] text-led-muted")}>
                <span />
                {HOUR_LABELS.map((h, k) => (
                  // biome-ignore lint/suspicious/noArrayIndexKey: one label per hour column
                  <span key={k}>{h}</span>
                ))}
              </div>
              {/* 24 hours a row can't each be 44 px on a phone. WCAG's spacing exception covers 22 px
                  cells 4 px apart, arrow keys move between them, and the readout names the hour. */}
              <div ref={grid} data-tap-grid className="contents">
                {cells.map((row, d) => (
                  <div key={HEAT_DAYS[d]} className={GRID}>
                    <span
                      aria-hidden
                      className={cx(
                        "sticky left-0 z-10 self-stretch bg-led font-mono text-xs leading-[2]",
                        now?.day === d ? "font-bold text-led-accent" : "text-led-fg/80",
                      )}
                    >
                      {HEAT_DAYS[d]}
                    </span>
                    {row.map((c) => {
                      const on = c.day === picked.day && c.hour === picked.hour;
                      const isNow = c.day === now?.day && c.hour === now.hour;
                      return (
                        <button
                          key={c.hour}
                          type="button"
                          data-cell={`${c.day}-${c.hour}`}
                          tabIndex={on ? 0 : -1}
                          aria-pressed={on}
                          aria-label={isNow ? `${c.label}, now` : c.label}
                          onClick={() => setPicked({ day: c.day, hour: c.hour })}
                          onKeyDown={(e) => move(e, c.day, c.hour)}
                          style={cellStyle(c.level)}
                          className={cx(
                            "aspect-square w-full cursor-pointer rounded-md border-2 p-0 transition-transform duration-100 hover:scale-118 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-led-accent aria-pressed:border-led-fg motion-reduce:transition-none",
                            c.level === 0 && "bg-led-off",
                            // Cyan, so it never reads as the picked cell's white border. One or the
                            // other: with both, `border-transparent` comes later in the CSS and wins.
                            isNow ? "border-led-accent" : "border-transparent",
                            c.level >= 50 / 60 && "shadow-[0_0_8px_rgb(34_211_238/0.5)]",
                          )}
                        />
                      );
                    })}
                  </div>
                ))}
              </div>
              <div aria-hidden className="mt-2 flex items-center gap-1.5 text-xs text-led-muted">
                <span>None</span>
                <span className="size-4 rounded bg-led-off" />
                <span className="size-4 rounded" style={cellStyle(0.125)} />
                <span className="size-4 rounded" style={cellStyle(0.5)} />
                <span className="size-4 rounded bg-led-accent" />
                <span>{range === "7d" ? "A full hour" : "A full hour every week"}</span>
              </div>
            </div>
          </div>

          <div className="flex min-w-0 flex-col gap-3.5">
            <div
              aria-live="polite"
              className="rounded-2xl border border-led-line bg-led-raised px-4.5 py-4"
            >
              <p className="m-0 font-mono text-[13px] text-led-muted">{cell?.when}</p>
              <p className="m-0 mt-1.5 font-display text-[34px] leading-none font-bold tracking-[-0.03em] tabular-nums glow-accent">
                {formatDuration(cell?.seconds ?? 0)}
              </p>
            </div>
            <Ember
              size={60}
              bubble="light"
              label="Ember"
              lines={[peakComment(findPeak(heatmap))]}
              className="items-start"
            />
          </div>
        </div>
      </LedPanel>
    </section>
  );
}

/**
 * The landing page's read-only "When you code": the same grid and bands, a sentence for the
 * peak instead of a readout, and nothing to pick.
 */
export function WhenYouCodePreview({ heatmap }: { heatmap: number[][] }) {
  const cells = buildHeatmap(heatmap, "7d");
  const peak = peakComment(findPeak(heatmap)).text;
  const heading = useId();
  const busiest = busiestCell(cells);
  const scroller = useRef<HTMLDivElement>(null);

  // On a narrow screen the hours scroll; open them on the busiest hour, as the profile does.
  useEffect(() => {
    const el = scroller.current;
    const on = el?.querySelector<HTMLElement>("[data-busiest]");
    if (el && on) el.scrollLeft = on.offsetLeft + on.offsetWidth / 2 - el.clientWidth / 2;
  }, []);

  return (
    <LedPanel
      aria-labelledby={heading}
      role="region"
      className="flex min-w-0 flex-col gap-1.5 rounded-3xl p-6"
    >
      <div className="mb-2 flex flex-wrap items-baseline justify-between gap-x-2">
        <h3 id={heading} className="font-display text-[22px] font-extrabold tracking-[-0.02em]">
          When you code
        </h3>
        <span className="text-[13px] text-led-muted">In your time zone</span>
      </div>
      <div
        role="img"
        aria-label={`A week of hours, darkest where there's no coding. ${peak}`}
        ref={scroller}
        className="relative overflow-x-auto"
      >
        <div className="flex min-w-120 flex-col gap-1">
          <div aria-hidden className={cx(GRID, "text-[11px] font-semibold text-led-fg/80")}>
            <span />
            {DAY_PARTS.map((p) => (
              <span
                key={p.name}
                className={cx("col-span-6 rounded-md px-1.5 py-0.5", PART_STYLE[p.name].bg)}
              >
                {p.name}
              </span>
            ))}
          </div>
          <div aria-hidden className={cx(GRID, "font-mono text-[10px] text-led-muted")}>
            <span />
            {HOUR_LABELS.map((h, k) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: one label per hour column
              <span key={k}>{h}</span>
            ))}
          </div>
          {cells.map((row, d) => (
            <div key={HEAT_DAYS[d]} aria-hidden className={GRID}>
              <span className="sticky left-0 z-10 self-stretch bg-led font-mono text-[11px] leading-[2] text-led-fg/80">
                {HEAT_DAYS[d]}
              </span>
              {row.map((c) => (
                <span
                  key={c.hour}
                  title={c.label}
                  data-busiest={c === busiest || undefined}
                  style={cellStyle(c.level)}
                  className={cx("aspect-square w-full rounded", c.level === 0 && "bg-led-off")}
                />
              ))}
            </div>
          ))}
        </div>
      </div>
      <p className="m-0 mt-2 text-sm text-led-muted">{peak}</p>
    </LedPanel>
  );
}
