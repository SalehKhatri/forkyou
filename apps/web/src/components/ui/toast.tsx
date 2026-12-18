"use client";

import { type ReactNode, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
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
        // 32 px to look at, 44 px to tap (docs/brand.md → Pages): the ::after reaches past it
        // without making the toast taller.
        className="relative ml-1 grid size-8 shrink-0 cursor-pointer place-items-center rounded-full text-inherit after:absolute after:-inset-1.5 after:rounded-full after:content-[''] hover:bg-bg/15 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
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

const TOAST_AREA = "toasts";
const stack =
  "pointer-events-none fixed inset-x-0 bottom-6 z-50 flex flex-col items-center gap-2 px-4";

/**
 * Where toasts appear: one stack at the bottom of the screen, placed once in the layout, so two
 * toasts at once (a badge earned as a friend accepts) sit one above the other, never on top.
 */
export function ToastArea() {
  return <div id={TOAST_AREA} className={stack} />;
}

/**
 * Puts a toast in the page's `ToastArea`. Toasts only ever appear after something happens in the
 * browser, so reading the document while rendering is safe. Without an area (a component test, a
 * page outside the layout) it draws its own.
 */
export function InToastArea({ children }: { children: ReactNode }) {
  const area = typeof document === "undefined" ? null : document.getElementById(TOAST_AREA);
  const toast = <div className="pointer-events-auto">{children}</div>;
  return area ? createPortal(toast, area) : <div className={stack}>{toast}</div>;
}
