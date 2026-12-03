"use client";

import { type ComponentProps, type ReactNode, useId } from "react";
import { cx } from "@/lib/cx";

const control =
  "w-full rounded-xl border border-field bg-surface px-3.5 text-[15px] text-fg placeholder:text-muted disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent aria-invalid:border-danger";

type FieldProps = {
  label: ReactNode;
  /** Shown under the control in the muted colour. */
  hint?: ReactNode;
  /** Replaces the hint, marks the control invalid and is read out with it. Say what to do. */
  error?: ReactNode;
};

/**
 * Label, control, then a hint or an error, with the ids wired up so the label names the control
 * and the hint or error is read out with it.
 */
function Field({
  id,
  label,
  hint,
  error,
  children,
}: FieldProps & { id: string; children: (described: string | undefined) => ReactNode }) {
  const noteId = `${id}-note`;
  const note = error ?? hint;
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-semibold">
        {label}
      </label>
      {children(note ? noteId : undefined)}
      {note && (
        <p
          id={noteId}
          className={cx(
            "mt-1.5 text-[13px]",
            error ? "font-medium text-danger-text" : "text-muted",
          )}
        >
          {note}
        </p>
      )}
    </div>
  );
}

export function TextField({
  label,
  hint,
  error,
  id,
  className,
  ...props
}: FieldProps & ComponentProps<"input">) {
  const generated = useId();
  const inputId = id ?? generated;
  return (
    <Field id={inputId} label={label} hint={hint} error={error}>
      {(described) => (
        <input
          id={inputId}
          aria-invalid={error ? true : undefined}
          aria-describedby={described}
          className={cx(control, "min-h-11", className)}
          {...props}
        />
      )}
    </Field>
  );
}

export function TextArea({
  label,
  hint,
  error,
  id,
  className,
  ...props
}: FieldProps & ComponentProps<"textarea">) {
  const generated = useId();
  const inputId = id ?? generated;
  return (
    <Field id={inputId} label={label} hint={hint} error={error}>
      {(described) => (
        <textarea
          id={inputId}
          aria-invalid={error ? true : undefined}
          aria-describedby={described}
          className={cx(control, "min-h-20 resize-y py-2.5 leading-normal", className)}
          {...props}
        />
      )}
    </Field>
  );
}

export function Select({
  label,
  hint,
  error,
  id,
  className,
  children,
  ...props
}: FieldProps & ComponentProps<"select">) {
  const generated = useId();
  const inputId = id ?? generated;
  return (
    <Field id={inputId} label={label} hint={hint} error={error}>
      {(described) => (
        <span className="relative block">
          <select
            id={inputId}
            aria-invalid={error ? true : undefined}
            aria-describedby={described}
            className={cx(control, "min-h-11 appearance-none pr-10", className)}
            {...props}
          >
            {children}
          </select>
          <svg
            aria-hidden
            width="12"
            height="12"
            viewBox="0 0 12 12"
            className="pointer-events-none absolute top-1/2 right-3.5 -translate-y-1/2"
          >
            <path
              d="M2 4l4 4 4-4"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
            />
          </svg>
        </span>
      )}
    </Field>
  );
}

export function Checkbox({
  label,
  className,
  ...props
}: { label: ReactNode } & Omit<ComponentProps<"input">, "type">) {
  return (
    <label className={cx("flex cursor-pointer items-center gap-2.5 text-[15px]", className)}>
      <input
        type="checkbox"
        className="size-[18px] accent-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        {...props}
      />
      {label}
    </label>
  );
}

type SwitchProps = {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  label: ReactNode;
  description?: ReactNode;
  disabled?: boolean;
  className?: string;
};

/** An on/off setting that applies at once, unlike a checkbox in a form that saves with a button. */
export function Switch({
  checked,
  onCheckedChange,
  label,
  description,
  disabled = false,
  className,
}: SwitchProps) {
  const id = useId();
  return (
    <div className={cx("flex items-center gap-4", disabled && "opacity-60", className)}>
      <div className="flex flex-1 flex-col gap-0.5">
        <span id={`${id}-label`} className="text-[15px] font-semibold">
          {label}
        </span>
        {description && (
          <span id={`${id}-desc`} className="text-sm text-muted">
            {description}
          </span>
        )}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-labelledby={`${id}-label`}
        aria-describedby={description ? `${id}-desc` : undefined}
        disabled={disabled}
        onClick={() => onCheckedChange(!checked)}
        className={cx(
          "relative h-[30px] w-[52px] shrink-0 cursor-pointer rounded-full transition-colors disabled:cursor-not-allowed motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
          checked ? "bg-accent" : "bg-field",
        )}
      >
        <span
          aria-hidden
          className={cx(
            "absolute top-[3px] left-[3px] size-6 rounded-full bg-surface shadow transition-transform motion-reduce:transition-none",
            checked && "translate-x-[22px]",
          )}
        />
      </button>
    </div>
  );
}
