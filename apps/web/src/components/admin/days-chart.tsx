"use client";

import type { StaffOverview } from "@forkyou/shared";
import { useId, useState } from "react";
import { axisTop } from "@/lib/axis";
import { cx } from "@/lib/cx";
import { formatDate, formatHours } from "@/lib/format";

type Day = StaffOverview["days"][number];

const short = (day: string) => formatDate(`${day}T00:00:00Z`).replace(/ \d{4}$/, "");

/**
 * "People coding, last 30 days": a bar per UTC day of how many people coded. Pick a bar to read
 * that day's numbers underneath.
 */
export function DaysChart({ days }: { days: Day[] }) {
  const heading = useId();
  const [picked, setPicked] = useState(days.length - 1);
  const top = axisTop(Math.max(0, ...days.map((d) => d.activeUsers)));
  const day = days[picked];
  const first = days[0];
  const middle = days[Math.floor(days.length / 2)];
  const last = days[days.length - 1];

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
          <div className="flex h-45 items-end gap-1 border-b border-border bg-[linear-gradient(var(--surface-2)_1px,transparent_1px)] bg-size-[100%_90px]">
            {days.map((d, k) => (
              <button
                key={d.day}
                type="button"
                aria-pressed={k === picked}
                aria-label={`${formatDate(`${d.day}T00:00:00Z`)}: ${d.activeUsers.toLocaleString("en-GB")} coded`}
                onClick={() => setPicked(k)}
                className="group flex h-full min-w-0 flex-1 cursor-pointer items-end rounded p-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
              >
                <span
                  className={cx(
                    "block w-full rounded-t rounded-b-sm transition-colors duration-100 motion-reduce:transition-none",
                    k === picked ? "bg-accent" : "bg-accent/30 group-hover:bg-accent/60",
                  )}
                  style={{
                    height: `${Math.max(d.activeUsers > 0 ? 2 : 0, (d.activeUsers / top) * 100)}%`,
                  }}
                />
              </button>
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
        <p
          aria-live="polite"
          className="m-0 flex flex-wrap gap-x-5.5 gap-y-1.5 rounded-[14px] bg-bg px-4 py-3 text-[15px]"
        >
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
