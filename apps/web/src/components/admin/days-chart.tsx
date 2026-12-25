"use client";

import type { StaffOverview } from "@forkyou/shared";
import { type KeyboardEvent, type PointerEvent, useId, useState } from "react";
import { axisTop } from "@/lib/axis";
import { cx } from "@/lib/cx";
import { formatDate, formatHours } from "@/lib/format";

type Day = StaffOverview["days"][number];

const short = (day: string) => formatDate(`${day}T00:00:00Z`).replace(/ \d{4}$/, "");

const STEP: Record<string, number> = {
  ArrowLeft: -1,
  ArrowDown: -1,
  ArrowRight: 1,
  ArrowUp: 1,
  PageDown: -7,
  PageUp: 7,
};

/**
 * A bar per UTC day of how many people coded, as one slider: tap or drag anywhere to pick the day
 * under your finger, or step with the keys. Thirty bars are too narrow to be a button each.
 */
export function DaysChart({ days }: { days: Day[] }) {
  const heading = useId();
  const [picked, setPicked] = useState(days.length - 1);
  const top = axisTop(Math.max(0, ...days.map((d) => d.activeUsers)));
  const day = days[picked];
  const first = days[0];
  const middle = days[Math.floor(days.length / 2)];
  const last = days[days.length - 1];
  const pick = (k: number) => setPicked(Math.min(days.length - 1, Math.max(0, k)));
  const label = (d: Day) =>
    `${formatDate(`${d.day}T00:00:00Z`)}: ${d.activeUsers.toLocaleString("en-GB")} coded`;

  function pickAt(event: PointerEvent<HTMLDivElement>) {
    const box = event.currentTarget.getBoundingClientRect();
    if (box.width > 0) pick(Math.floor(((event.clientX - box.left) / box.width) * days.length));
  }

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const step = STEP[event.key];
    if (step !== undefined) pick(picked + step);
    else if (event.key === "Home") pick(0);
    else if (event.key === "End") pick(days.length - 1);
    else return;
    event.preventDefault();
  }

  return (
    <section
      aria-labelledby={heading}
      className="flex flex-col gap-4 rounded-card border border-border bg-surface px-6 py-5.5 shadow-card"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2.5">
        <h2 id={heading} className="font-display text-[22px] font-extrabold tracking-[-0.02em]">
          People coding, last 30 days
        </h2>
        <span className="text-[13px] text-muted">UTC days · pick a day</span>
      </div>
      <div className="flex items-stretch gap-3.5">
        <div
          aria-hidden
          className="flex flex-col justify-between pb-5.5 text-right font-mono text-xs text-muted"
        >
          <span>{top.toLocaleString("en-GB")}</span>
          <span>{(top / 2).toLocaleString("en-GB")}</span>
          <span>0</span>
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          <div
            role="slider"
            tabIndex={0}
            aria-labelledby={heading}
            aria-valuemin={0}
            aria-valuemax={days.length - 1}
            aria-valuenow={picked}
            aria-valuetext={day ? label(day) : undefined}
            onKeyDown={onKeyDown}
            onPointerDown={(e) => {
              if (e.button !== 0) return; // a right-click opens the menu, it doesn't pick
              e.currentTarget.setPointerCapture?.(e.pointerId);
              pickAt(e);
            }}
            onPointerMove={(e) => {
              if (e.currentTarget.hasPointerCapture?.(e.pointerId)) pickAt(e);
            }}
            className="flex h-45 cursor-pointer touch-pan-y items-end gap-1 rounded border-b border-border bg-[linear-gradient(var(--surface-2)_1px,transparent_1px)] bg-size-[100%_90px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            {days.map((d, k) => (
              <span key={d.day} className="group flex h-full min-w-0 flex-1 items-end">
                <span
                  className={cx(
                    "block w-full rounded-t rounded-b-sm transition-colors duration-100 motion-reduce:transition-none",
                    k === picked ? "bg-accent" : "bg-accent/30 group-hover:bg-accent/60",
                  )}
                  style={{
                    height: `${Math.max(d.activeUsers > 0 ? 2 : 0, (d.activeUsers / top) * 100)}%`,
                  }}
                />
              </span>
            ))}
          </div>
          <div aria-hidden className="flex justify-between font-mono text-xs text-muted">
            <span>{first && short(first.day)}</span>
            <span>{middle && short(middle.day)}</span>
            <span>{last && short(last.day)}</span>
          </div>
        </div>
      </div>
      {day && (
        // Not aria-live: the slider's value text already says the day, once per step.
        <p className="m-0 flex flex-wrap gap-x-5.5 gap-y-1.5 rounded-[14px] bg-bg px-4 py-3 text-[15px]">
          <strong>{formatDate(`${day.day}T00:00:00Z`)}</strong>
          <span>
            <span className="font-display font-bold tabular-nums">
              {day.activeUsers.toLocaleString("en-GB")}
            </span>{" "}
            coded
          </span>
          <span>
            <span className="font-display font-bold tabular-nums">{formatHours(day.seconds)}</span>{" "}
            in total
          </span>
          <span>
            <span className="font-display font-bold tabular-nums">
              {day.signups.toLocaleString("en-GB")}
            </span>{" "}
            new accounts
          </span>
        </p>
      )}
    </section>
  );
}
