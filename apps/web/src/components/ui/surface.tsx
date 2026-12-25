import type { ComponentProps, ReactNode } from "react";
import { cx } from "@/lib/cx";

export function Card({ className, ...props }: ComponentProps<"section">) {
  return (
    <section
      className={cx("rounded-card border border-border bg-surface p-6 shadow-card", className)}
      {...props}
    />
  );
}

export function CardTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-4 flex items-center justify-between gap-3">
      <h2 className="font-display text-[22px] font-extrabold tracking-[-0.02em]">{children}</h2>
      {action}
    </div>
  );
}

/**
 * Dark in both themes: a scoreboard is lit, not printed. `font-pixel` belongs here and nowhere
 * else. The border is what sets it apart from the near-black page in dark mode.
 */
export function LedPanel({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      className={cx("led-matrix rounded-panel border border-border p-5 shadow-panel", className)}
      {...props}
    />
  );
}

type NoticeTone = "info" | "danger";

const tones: Record<NoticeTone, { box: string; icon: ReactNode }> = {
  info: {
    box: "border-accent/40 bg-accent-soft",
    icon: (
      <svg
        aria-hidden
        width="20"
        height="20"
        viewBox="0 0 24 24"
        className="mt-0.5 shrink-0 text-accent"
      >
        <circle cx="12" cy="12" r="10" fill="none" stroke="currentColor" strokeWidth="2" />
        <path
          d="M12 7.5v6M12 16.5v.5"
          stroke="currentColor"
          strokeWidth="2.4"
          strokeLinecap="round"
        />
      </svg>
    ),
  },
  danger: {
    box: "border-danger-text/40 bg-danger-soft",
    icon: (
      <svg
        aria-hidden
        width="20"
        height="20"
        viewBox="0 0 24 24"
        className="mt-0.5 shrink-0 text-danger-text"
      >
        <path
          d="M12 3l10 18H2z"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinejoin="round"
        />
        <path
          d="M12 10v4.5M12 17.5v.5"
          stroke="currentColor"
          strokeWidth="2.4"
          strokeLinecap="round"
        />
      </svg>
    ),
  },
};

/** Pass `role="alert"` when it appears in response to an action, so screen readers announce it. */
export function Notice({
  tone = "info",
  title,
  children,
  className,
  compact = false,
  ...props
}: {
  tone?: NoticeTone;
  title?: ReactNode;
  /** Drops the icon on phones, for a notice holding rows of its own that need the width. */
  compact?: boolean;
} & ComponentProps<"div">) {
  const t = tones[tone];
  return (
    <div
      className={cx(
        "flex gap-3 rounded-2xl border px-4 py-3.5 text-[15px] leading-normal",
        t.box,
        className,
      )}
      {...props}
    >
      {compact ? <span className="mt-1.5 max-sm:hidden">{t.icon}</span> : t.icon}
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        {title && <strong className="font-semibold">{title}</strong>}
        <div>{children}</div>
      </div>
    </div>
  );
}
