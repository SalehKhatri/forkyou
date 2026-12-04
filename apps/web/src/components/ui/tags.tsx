import type { ComponentProps } from "react";
import { cx } from "@/lib/cx";

type PillTone = "neutral" | "accent" | "you" | "win" | "danger";

const pillTones: Record<PillTone, string> = {
  neutral: "bg-surface-2 text-fg",
  accent: "bg-accent-soft text-accent",
  you: "bg-accent text-accent-fg",
  win: "bg-win text-win-fg",
  danger: "bg-danger-soft text-danger-text",
};

/** A short status or label: "NEW", "YOU", a staff role, "Hidden from the board". */
export function Pill({
  tone = "neutral",
  className,
  ...props
}: { tone?: PillTone } & ComponentProps<"span">) {
  return (
    <span
      className={cx(
        "inline-flex h-6 items-center gap-1.5 rounded-full px-2.5 text-xs font-semibold",
        pillTones[tone],
        className,
      )}
      {...props}
    />
  );
}

/** A technical value in mono: an API key prefix, a setting name. */
export function Chip({ className, ...props }: ComponentProps<"span">) {
  return (
    <span
      className={cx(
        "inline-flex h-6 items-center rounded-full bg-surface-2 px-2.5 font-mono text-[13px] text-fg",
        className,
      )}
      {...props}
    />
  );
}

const MEDALS = {
  1: { fill: "bg-win", label: "Gold, first place" },
  2: { fill: "bg-medal-silver", label: "Silver, second place" },
  3: { fill: "bg-medal-bronze", label: "Bronze, third place" },
} as const;

/** Ranks 1 to 3 on the board. The number is on the medal, so it never relies on colour alone. */
export function Medal({ rank, className }: { rank: 1 | 2 | 3; className?: string }) {
  const medal = MEDALS[rank];
  return (
    <span
      role="img"
      aria-label={medal.label}
      className={cx(
        "grid size-9 place-items-center rounded-full border-[2.5px] border-win-fg font-display text-[17px] font-extrabold text-win-fg ring-[3px] ring-surface",
        medal.fill,
        className,
      )}
    >
      {rank}
    </span>
  );
}

/** Pulsing dot for "coding now". Only shown for people who choose to show it. */
export function OnlineDot({
  label = "Coding now",
  onDark = false,
}: {
  label?: string;
  /** On an LED panel: the bright green in both themes, as on the dark site. */
  onDark?: boolean;
}) {
  return (
    <span
      role="img"
      aria-label={label}
      title={label}
      className={cx(
        "inline-block size-2 shrink-0 rounded-full [animation:pulse-dot_2s_ease-in-out_infinite] motion-reduce:[animation:none]",
        onDark ? "bg-led-online" : "bg-online",
      )}
    />
  );
}

export function Avatar({
  src,
  name,
  size = 28,
  you = false,
  onDark = false,
}: {
  src: string | null;
  name: string;
  size?: number;
  /** A cyan ring: this avatar is the signed-in user (docs/brand.md → The board). */
  you?: boolean;
  /** On an LED panel, which is dark in both themes, so a missing picture isn't a light disc. */
  onDark?: boolean;
}) {
  const ring = you && "ring-2 ring-accent ring-offset-2 ring-offset-surface";
  if (!src) {
    return (
      <span
        aria-hidden
        // The letter grows with the avatar, so a large one on the profile isn't a dot.
        style={{ width: size, height: size, fontSize: Math.max(12, Math.round(size * 0.4)) }}
        className={cx(
          "inline-flex shrink-0 items-center justify-center rounded-full font-mono",
          onDark ? "bg-led-off text-led-muted" : "bg-surface-2 text-muted",
          ring,
        )}
      >
        {name.slice(0, 1).toUpperCase()}
      </span>
    );
  }
  return (
    // biome-ignore lint/performance/noImgElement: tiny avatars; next/image adds little here
    <img
      src={src}
      alt=""
      width={size}
      height={size}
      className={cx("shrink-0 rounded-full", ring)}
    />
  );
}

/** Clamps a percentage to 0 to 100, rounding to a whole number for `aria-valuenow`. */
function clampPercent(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round(Math.min(100, Math.max(0, value)));
}

export function ProgressBar({
  value,
  label,
  tone = "accent",
  className,
}: {
  /** 0 to 100. Values outside are clamped. */
  value: number;
  /** What the bar measures, for screen readers: "Progress to passing tove". */
  label: string;
  tone?: "accent" | "win";
  className?: string;
}) {
  const pct = clampPercent(value);
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuenow={pct}
      aria-valuemin={0}
      aria-valuemax={100}
      className={cx("h-3 overflow-hidden rounded-full bg-surface-2", className)}
    >
      <div
        className={cx("h-full rounded-full", tone === "win" ? "bg-win" : "bg-accent")}
        style={{ width: `${pct}%` }}
      />
    </div>
  );
}
