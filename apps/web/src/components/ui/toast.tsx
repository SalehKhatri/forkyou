"use client";

import { type ReactNode, useEffect, useRef, useState } from "react";
import { cx } from "@/lib/cx";

type ToastProps = {
  children: ReactNode;
  /** Shown before the text, such as the badge that was just earned. Decorative. */
  icon?: ReactNode;
  /** Called when it leaves: dismissed, or after `durationMs`. */
  onDismiss: () => void;
  /** How long it stays. Hovering or focusing it holds it in place. */
  durationMs?: number;
  className?: string;
};

/**
 * A quiet confirmation that leaves by itself (docs/brand.md → Toasts). It's a polite live
 * region, so screen readers announce it without moving focus, and it never holds anything the
 * user must act on.
 */
export function Toast({ children, icon, onDismiss, durationMs = 6000, className }: ToastProps) {
  const [held, setHeld] = useState(false);
  // The latest callback, so a new one from the parent doesn't restart the timer.
  const dismiss = useRef(onDismiss);
  useEffect(() => {
    dismiss.current = onDismiss;
  }, [onDismiss]);

  useEffect(() => {
    if (held) return;
    const timer = setTimeout(() => dismiss.current(), durationMs);
    return () => clearTimeout(timer);
  }, [held, durationMs]);

  return (
    <div
      role="status"
      onPointerEnter={() => setHeld(true)}
      onPointerLeave={() => setHeld(false)}
      onFocus={() => setHeld(true)}
      onBlur={() => setHeld(false)}
      className={cx(
        "toast-pop flex items-center gap-3 rounded-2xl bg-fg py-3 pr-3.5 pl-4 text-[15px] text-bg shadow-panel",
        className,
      )}
    >
      {icon && (
        <span aria-hidden="true" className="flex shrink-0">
          {icon}
        </span>
      )}
      <span className="min-w-0">{children}</span>
      <button
        type="button"
        aria-label="Dismiss"
        onClick={onDismiss}
        className="ml-1 grid size-8 shrink-0 cursor-pointer place-items-center rounded-full text-inherit hover:bg-bg/15 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
      >
        <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24">
          <path
            d="M6 6l12 12M18 6L6 18"
            stroke="currentColor"
            strokeWidth="2.4"
            strokeLinecap="round"
          />
        </svg>
      </button>
    </div>
  );
}
