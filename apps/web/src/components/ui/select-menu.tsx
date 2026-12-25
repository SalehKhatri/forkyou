"use client";

import * as Menu from "@radix-ui/react-dropdown-menu";
import { type ReactNode, useId } from "react";
import { cx } from "@/lib/cx";

export type SelectOption<T extends string> = { value: T; label: ReactNode };

/**
 * A button that opens a menu of choices, drawn in the brand instead of the browser's `<select>`.
 * Its name is the label then the current choice ("Time window This week").
 */
export function SelectMenu<T extends string>({
  id,
  labelledBy,
  describedBy,
  invalid,
  value,
  options,
  onValueChange,
  disabled,
  align = "start",
  className,
}: {
  id?: string;
  /** The id of the element naming it, usually a <label>. */
  labelledBy: string;
  describedBy?: string;
  invalid?: boolean;
  value: T;
  options: ReadonlyArray<SelectOption<T>>;
  onValueChange: (value: T) => void;
  disabled?: boolean;
  /** Which edge of the trigger the menu lines up with. */
  align?: "start" | "end";
  /** The trigger's look: a form field's or an LED panel's. */
  className: string;
}) {
  const valueId = useId();
  return (
    <Menu.Root>
      <Menu.Trigger
        id={id}
        disabled={disabled}
        aria-labelledby={`${labelledBy} ${valueId}`}
        aria-describedby={describedBy}
        aria-invalid={invalid ? true : undefined}
        className={cx(
          "inline-flex min-h-11 cursor-pointer items-center justify-between gap-3 text-left disabled:cursor-default",
          className,
        )}
      >
        {/* Every choice in one cell, only the current one visible: the trigger keeps the widest
            one's width, so it doesn't jump when the choice changes. */}
        <span className="grid min-w-0">
          {options.map((o) => (
            <span
              key={o.value}
              id={o.value === value ? valueId : undefined}
              className={cx("col-start-1 row-start-1 truncate", o.value !== value && "invisible")}
            >
              {o.label}
            </span>
          ))}
        </span>
        <svg aria-hidden width="12" height="12" viewBox="0 0 12 12" className="shrink-0">
          <path
            d="M2 4l4 4 4-4"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
        </svg>
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Content
          align={align}
          sideOffset={6}
          // Radix names the menu after the trigger's id, which `id` above replaces.
          aria-labelledby={labelledBy}
          className="z-50 flex min-w-(--radix-dropdown-menu-trigger-width) flex-col rounded-2xl border border-border bg-surface p-1.5 text-fg shadow-card"
        >
          {/* Radix reports the checked item again; a <select> doesn't. */}
          <Menu.RadioGroup
            value={value}
            onValueChange={(v) => v !== value && onValueChange(v as T)}
          >
            {options.map((o) => (
              <Menu.RadioItem
                key={o.value}
                value={o.value}
                className="flex min-h-11 cursor-pointer items-center justify-between gap-4 rounded-[10px] px-2 text-[15px] outline-none select-none data-[highlighted]:bg-surface-2 data-[state=checked]:font-semibold"
              >
                {o.label}
                <Menu.ItemIndicator>
                  <svg
                    aria-hidden
                    width="14"
                    height="14"
                    viewBox="0 0 24 24"
                    className="text-accent"
                  >
                    <path
                      d="M5 12.5l4.5 4.5L19 7.5"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="3"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                </Menu.ItemIndicator>
              </Menu.RadioItem>
            ))}
          </Menu.RadioGroup>
        </Menu.Content>
      </Menu.Portal>
    </Menu.Root>
  );
}
