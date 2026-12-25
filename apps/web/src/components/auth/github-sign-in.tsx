import { cx } from "@/lib/cx";
import { buttonClass } from "../ui";

/**
 * A plain link, not fetch or next/link: OAuth needs a full-page redirect, and a prefetch would start
 * a second round. `pickAccount` is the quieter link that asks GitHub for its account picker.
 */
export function GitHubSignIn({
  next,
  pickAccount = false,
  className,
}: {
  next?: string;
  pickAccount?: boolean;
  className?: string;
}) {
  const href = signInHref(next, pickAccount);
  if (pickAccount) {
    return (
      <a
        href={href}
        className={cx(
          "inline-flex min-h-11 items-center rounded-md px-1 text-sm font-medium text-muted underline-offset-2 hover:text-fg hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
          className,
        )}
      >
        Use a different GitHub account
      </a>
    );
  }
  return (
    <a href={href} className={cx(buttonClass("primary"), "gap-2", className)}>
      <svg aria-hidden viewBox="0 0 16 16" className="size-4" fill="currentColor">
        <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z" />
      </svg>
      Continue with GitHub
    </a>
  );
}

export function signInHref(next?: string, pickAccount = false): string {
  const query = new URLSearchParams();
  if (next) query.set("next", next);
  if (pickAccount) query.set("prompt", "select_account");
  return `/api/auth/github${query.size ? `?${query}` : ""}`;
}
