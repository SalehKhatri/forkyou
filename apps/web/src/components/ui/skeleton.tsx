import { cx } from "@/lib/cx";

/**
 * Size it like what's loading, so the page doesn't jump; still under reduced motion. Give the
 * loading region `aria-busy` instead of labelling skeletons: screen readers skip them.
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
