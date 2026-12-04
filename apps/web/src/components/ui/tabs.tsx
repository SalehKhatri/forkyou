"use client";

import * as RadixTabs from "@radix-ui/react-tabs";
import type { ComponentProps } from "react";
import { cx } from "@/lib/cx";

/**
 * Segmented tabs, like the profile's 7 days / 30 days / Year switch. Radix handles the roles,
 * arrow keys and focus; this only styles them. Put a `TabPanel` per value, or one that you
 * re-render, after the list.
 */
export const Tabs = RadixTabs.Root;

export function TabList({
  className,
  ...props
}: ComponentProps<typeof RadixTabs.List> & { "aria-label": string }) {
  return (
    <RadixTabs.List
      className={cx(
        "inline-flex rounded-full border border-border bg-surface p-1 shadow-card",
        className,
      )}
      {...props}
    />
  );
}

export function Tab({ className, ...props }: ComponentProps<typeof RadixTabs.Trigger>) {
  return (
    <RadixTabs.Trigger
      className={cx(
        "min-h-10 cursor-pointer rounded-full px-4 text-[15px] font-medium text-muted transition-colors duration-150 hover:text-fg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent data-[state=active]:bg-fg data-[state=active]:font-semibold data-[state=active]:text-bg motion-reduce:transition-none",
        className,
      )}
      {...props}
    />
  );
}

export function TabPanel({ className, ...props }: ComponentProps<typeof RadixTabs.Content>) {
  return (
    <RadixTabs.Content
      className={cx(
        "focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent",
        className,
      )}
      {...props}
    />
  );
}
