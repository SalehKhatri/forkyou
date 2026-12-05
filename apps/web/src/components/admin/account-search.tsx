"use client";

import type { StaffUserListItem } from "@forkyou/shared";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type FormEvent, useEffect, useId, useState } from "react";
import { api } from "@/lib/api.client";
import { cx } from "@/lib/cx";
import { formatAgo } from "@/lib/format";
import { Avatar, Card, Notice, Pill } from "../ui";
import { RolePill } from "./role-pill";

/** How long to wait after the last keystroke before searching. */
export const SEARCH_DELAY_MS = 250;

type AccountSearchProps = {
  /** The most recently seen accounts, loaded with the page, shown before anything is typed. */
  recent: StaffUserListItem[];
  /** The account that's open below, if any. */
  selected: string | null;
  /** The server's clock for this render, so "5 minutes ago" matches after hydration. */
  now: string;
};

const href = (username: string) => `/admin?tab=accounts&user=${encodeURIComponent(username)}`;

/**
 * Finding an account: recently seen accounts to start with, filtered as you type, ignoring case.
 * Any staff member may look anyone up, since looking isn't acting (ADR 0009).
 */
export function AccountSearch({ recent, selected, now }: AccountSearchProps) {
  const router = useRouter();
  const inputId = useId();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState(recent);
  const [error, setError] = useState<string | null>(null);
  const at = new Date(now);

  useEffect(() => {
    const q = query.trim();
    if (!q) {
      setResults(recent);
      setError(null);
      return;
    }
    let cancelled = false;
    const timer = setTimeout(() => {
      api<StaffUserListItem[]>(`/v1/staff/users?q=${encodeURIComponent(q)}`)
        .then((found) => {
          if (cancelled) return;
          setResults(found);
          setError(null);
        })
        .catch((e: Error) => {
          if (!cancelled) setError(e.message);
        });
    }, SEARCH_DELAY_MS);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query, recent]);

  function openFirst(event: FormEvent) {
    event.preventDefault();
    const first = results[0];
    if (first) router.push(href(first.username));
  }

  const searching = query.trim() !== "";
  return (
    <Card className="flex flex-col gap-3 p-5">
      <search>
        <form onSubmit={openFirst} className="flex flex-col gap-1.5">
          <label htmlFor={inputId} className="text-[15px] font-semibold">
            Find an account
          </label>
          <input
            id={inputId}
            type="search"
            placeholder="GitHub username, any case"
            autoComplete="off"
            spellCheck={false}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-describedby={`${inputId}-hint`}
            className="min-h-11 w-full rounded-xl border border-field bg-surface px-3.5 text-[15px] text-fg placeholder:text-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          />
          <span id={`${inputId}-hint`} className="text-[13px] text-muted">
            {searching ? "Press Enter to open the first match." : "Recently seen accounts."}
          </span>
        </form>
      </search>

      {error && (
        <Notice tone="danger" role="alert">
          {error}
        </Notice>
      )}

      <p aria-live="polite" className="sr-only">
        {searching
          ? `${results.length} ${results.length === 1 ? "account" : "accounts"} found`
          : ""}
      </p>
      {results.length === 0 ? (
        <p className="m-0 px-1 py-2 text-[15px] text-muted">
          {searching ? (
            <>
              No account matches <strong className="text-fg">{query.trim()}</strong>.
            </>
          ) : (
            "No accounts yet."
          )}
        </p>
      ) : (
        <ul className="m-0 flex max-h-96 list-none flex-col gap-1 overflow-y-auto p-0">
          {results.map((u) => {
            const open = selected?.toLowerCase() === u.username.toLowerCase();
            return (
              <li key={u.username}>
                <Link
                  href={href(u.username)}
                  aria-current={open ? "true" : undefined}
                  className={cx(
                    "flex items-center gap-3 rounded-xl px-3 py-2 transition-colors duration-150 hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent motion-reduce:transition-none",
                    open && "bg-accent-soft",
                  )}
                >
                  <Avatar src={u.avatarUrl} name={u.username} size={32} />
                  <span className="min-w-0 flex-1 truncate text-[15px] font-semibold">
                    {u.username}
                  </span>
                  {u.staffRole && <RolePill role={u.staffRole} />}
                  {u.hidden && <Pill tone="danger">Hidden</Pill>}
                  <span className="hidden w-36 text-right text-[13px] text-muted sm:block">
                    {u.lastSeenAt ? `seen ${formatAgo(u.lastSeenAt, at)}` : "never seen"}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}
