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
 * The scoreboard: a dark dot-matrix panel in both themes, because a scoreboard is lit, not
 * printed. The pixel font (`font-pixel`) belongs here and nowhere else (docs/brand.md → Type).
 * The hairline border is what separates it from the page in dark mode, where the panel and the
 * page are almost the same black.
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

/**
 * Something the account needs to know (info) or something that went wrong (danger). Pass
 * `role="alert"` when it appears in response to an action, so screen readers announce it.
 */
export function Notice({
  tone = "info",
  title,
  children,
  className,
  ...props
}: { tone?: NoticeTone; title?: ReactNode } & ComponentProps<"div">) {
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
      {t.icon}
      <div className="flex flex-col gap-1">
        {title && <strong className="font-semibold">{title}</strong>}
        <div>{children}</div>
      </div>
    </div>
  );
}
