import Link from "next/link";
import type { ComponentProps } from "react";
import { cx } from "@/lib/cx";

/** One primary action per view, in the accent. Danger only for things that delete or revoke. */
type ButtonVariant = "primary" | "secondary" | "quiet" | "danger" | "danger-soft";
type ButtonSize = "md" | "sm";

const variants: Record<ButtonVariant, string> = {
  primary: "bg-accent text-accent-fg hover:bg-accent-hover",
  secondary: "border border-field bg-surface text-fg hover:border-fg",
  quiet: "text-fg hover:bg-surface-2",
  danger: "bg-danger text-danger-fg hover:bg-danger-hover",
  "danger-soft": "border border-danger-text/40 text-danger-text hover:border-danger-text",
};

const sizes: Record<ButtonSize, string> = {
  md: "min-h-11 px-[18px] text-[15px]",
  sm: "min-h-9 px-3.5 text-sm",
};

// Buttons lift a pixel on hover and press on click (docs/brand.md → Motion).
const base =
  "inline-flex items-center justify-center gap-2 rounded-full font-semibold whitespace-nowrap transition hover:-translate-y-px active:translate-y-px motion-reduce:transform-none motion-reduce:transition-none disabled:pointer-events-none disabled:opacity-45 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent";

/** The button look, for an element that has to be something else (a plain `<a>` download). */
export function buttonClass(variant: ButtonVariant = "secondary", size: ButtonSize = "md") {
  return cx(base, variants[variant], sizes[size]);
}

type ButtonProps = ComponentProps<"button"> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
  /** Shows a spinner, disables the button and tells assistive tech it's working. */
  busy?: boolean;
};

/**
 * A button. It's `type="button"` unless you say otherwise, so one inside a form never submits it
 * by accident; give the form's own submit button `type="submit"`.
 */
export function Button({
  type = "button",
  variant = "secondary",
  size = "md",
  busy = false,
  disabled,
  className,
  children,
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={cx(buttonClass(variant, size), className)}
      disabled={disabled || busy}
      aria-busy={busy || undefined}
      {...props}
    >
      {busy && (
        <span
          aria-hidden
          className="size-4 animate-spin rounded-full border-2 border-current border-r-transparent motion-reduce:animate-none"
        />
      )}
      {children}
    </button>
  );
}

export function ButtonLink({
  variant = "secondary",
  size = "md",
  className,
  ...props
}: ComponentProps<typeof Link> & { variant?: ButtonVariant; size?: ButtonSize }) {
  return <Link className={cx(buttonClass(variant, size), className)} {...props} />;
}
