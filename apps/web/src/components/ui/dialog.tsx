"use client";

import * as RadixDialog from "@radix-ui/react-dialog";
import type { ReactNode } from "react";
import { cx } from "@/lib/cx";

type DialogProps = {
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** The control that opens it, such as a `Button`. */
  trigger?: ReactNode;
  title: string;
  /** One line under the title, read out when the dialog opens. */
  description?: ReactNode;
  /** "sm" for a confirmation, "lg" for an editor with a preview beside it. */
  size?: "sm" | "lg";
  children: ReactNode;
};

/**
 * A modal dialog (docs/brand.md → Dialogs), on the Radix primitive so focus stays inside while
 * it's open, Escape closes it and focus goes back to what opened it. Confirm only what can't be
 * undone, and name the thing in the button.
 */
export function Dialog({
  open,
  onOpenChange,
  trigger,
  title,
  description,
  size = "sm",
  children,
}: DialogProps) {
  return (
    <RadixDialog.Root open={open} onOpenChange={onOpenChange}>
      {trigger && <RadixDialog.Trigger asChild>{trigger}</RadixDialog.Trigger>}
      <RadixDialog.Portal>
        <RadixDialog.Overlay className="fixed inset-0 z-50 bg-led/60" />
        <RadixDialog.Content
          className={cx(
            "toast-pop fixed top-1/2 left-1/2 z-50 flex max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] -translate-x-1/2 -translate-y-1/2 flex-col gap-4 overflow-y-auto rounded-panel border border-border bg-surface p-6 text-fg shadow-panel",
            size === "sm" ? "max-w-100" : "max-w-275",
          )}
          {...(description ? {} : { "aria-describedby": undefined })}
        >
          {/* The title and Close stay in view while a long dialog scrolls: the row sticks to the
              top edge (-top-6 undoes the padding the stick is measured from) and covers that
              padding with its background, so nothing shows above it. */}
          <div className="sticky -top-6 z-10 -mx-6 -mt-6 flex items-start gap-4 bg-surface px-6 pt-6 pb-1">
            <div className="flex min-w-0 flex-1 flex-col gap-1.5">
              <RadixDialog.Title className="font-display text-2xl font-extrabold tracking-[-0.02em]">
                {title}
              </RadixDialog.Title>
              {description && (
                <RadixDialog.Description className="m-0 text-[15px] text-muted">
                  {description}
                </RadixDialog.Description>
              )}
            </div>
            <RadixDialog.Close
              aria-label="Close"
              // 40 px to look at, 44 px to tap (docs/brand.md → Pages).
              className="relative grid size-10 shrink-0 cursor-pointer place-items-center rounded-full text-muted after:absolute after:-inset-0.5 after:rounded-full after:content-[''] hover:bg-surface-2 hover:text-fg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24">
                <path
                  d="M6 6l12 12M18 6L6 18"
                  stroke="currentColor"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                />
              </svg>
            </RadixDialog.Close>
          </div>
          {/* Its own stacking context, so nothing inside (a board row's "YOU" tag) can draw over the
              sticky title row while the dialog scrolls. */}
          <div className="isolate flex flex-col gap-4">{children}</div>
        </RadixDialog.Content>
      </RadixDialog.Portal>
    </RadixDialog.Root>
  );
}

/** Wraps a button that should close the dialog it's in, like "Cancel". */
export const DialogClose = RadixDialog.Close;
