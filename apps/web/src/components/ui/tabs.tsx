"use client";

import * as RadixTabs from "@radix-ui/react-tabs";
import type { ComponentProps } from "react";
import { cx } from "@/lib/cx";

/**
 * Tabs. Radix handles the roles, arrow keys and focus; this only styles them. Put a `TabPanel` per
 * value, or one that you re-render, after the list.
 *
 * - `segmented` (the default): a pill switch, like the profile's 7 days / 30 days / Year.
 * - `led`: underlined words on an LED panel, like the board's Everyone / Friends.
 */
export const Tabs = RadixTabs.Root;

type Variant = "segmented" | "led";

const LIST: Record<Variant, string> = {
  segmented: "inline-flex rounded-full border border-border bg-surface p-1 shadow-card",
  led: "flex gap-5.5",
};

const TAB: Record<Variant, string> = {
  segmented:
    "min-h-10 rounded-full px-4 text-[15px] font-medium text-muted hover:text-fg focus-visible:outline-accent data-[state=active]:bg-fg data-[state=active]:font-semibold data-[state=active]:text-bg",
  led: "min-h-11 border-b-2 border-transparent px-0.5 text-base font-semibold text-led-muted hover:text-led-fg focus-visible:outline-led-accent data-[state=active]:border-led-accent data-[state=active]:text-led-fg",
};

export function TabList({
  className,
  variant = "segmented",
  ...props
}: ComponentProps<typeof RadixTabs.List> & { "aria-label": string; variant?: Variant }) {
  return <RadixTabs.List className={cx(LIST[variant], className)} {...props} />;
}

export function Tab({
  className,
  variant = "segmented",
  ...props
}: ComponentProps<typeof RadixTabs.Trigger> & { variant?: Variant }) {
  return (
    <RadixTabs.Trigger
      className={cx(
        "cursor-pointer transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 motion-reduce:transition-none",
        TAB[variant],
        className,
      )}
      {...props}
    />
  );
}

/** `led` rings focus in the LED accent, like the tabs on an LED panel. */
export function TabPanel({
  variant = "plain",
  className,
  ...props
}: ComponentProps<typeof RadixTabs.Content> & { variant?: "plain" | "led" }) {
  return (
    <RadixTabs.Content
      className={cx(
        "focus-visible:outline-2 focus-visible:outline-offset-4",
        variant === "led" ? "focus-visible:outline-led-accent" : "focus-visible:outline-accent",
        className,
      )}
      {...props}
    />
  );
}
