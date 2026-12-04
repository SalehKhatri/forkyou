import { cx } from "@/lib/cx";

/**
 * A placeholder the size of what's loading, so the page doesn't jump when it arrives. It pulses
 * gently, and stays still under reduced motion. Give the loading region `aria-busy` instead of
 * labelling skeletons: screen readers skip them.
 */
export function Skeleton({ className }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={cx(
        "block animate-pulse rounded-xl bg-surface-2 motion-reduce:animate-none",
        className,
      )}
    />
  );
}
