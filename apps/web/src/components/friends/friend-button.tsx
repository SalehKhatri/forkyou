"use client";

import type { FriendRequestResult, FriendStatus } from "@forkyou/shared";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { api } from "@/lib/api.client";
import { cx } from "@/lib/cx";
import { friendStatusLine } from "@/lib/friends";
import { Button, buttonClass, Pill } from "../ui";

type Status = FriendStatus["status"];

/**
 * "Add friend" and what comes after it (ADR 0027), on someone's profile and on the page a friend
 * link opens. Shows where you stand and the next step: ask, cancel your request, accept theirs,
 * or nothing more to do. Signed out, it signs you in and brings you back. With `token`, asking
 * goes through their friend link, which reaches them even when their profile is switched off.
 *
 * After each step, focus moves to the control that replaced the one you pressed, and screen
 * readers hear where you stand now.
 */
export function FriendButton({
  username,
  initial,
  token,
  returnTo,
  onChange,
}: {
  username: string;
  /** Where you stand, from the server; `signed-out` when there's no one to ask as. */
  initial: Status | "signed-out";
  token?: string;
  /** The page to come back to after signing in (`/u/ada`, `/f/<token>`). */
  returnTo: string;
  /** Told each time where you stand changes, for a page that says it in its own words. */
  onChange?: (status: Status) => void;
}) {
  const [status, setStatus] = useState(initial);
  const [busy, setBusy] = useState<"ask" | "cancel" | "accept" | "decline" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [announce, setAnnounce] = useState("");
  const group = useRef<HTMLDivElement>(null);
  const moved = useRef(false);

  // The pressed button is gone once the status changes: focus what took its place, or the group.
  // biome-ignore lint/correctness/useExhaustiveDependencies: runs when the status changes
  useEffect(() => {
    if (!moved.current) return;
    moved.current = false;
    const next = group.current?.querySelector<HTMLElement>("button, a") ?? group.current;
    next?.focus();
  }, [status]);

  async function run(key: NonNullable<typeof busy>, action: () => Promise<Status>) {
    setBusy(key);
    setError(null);
    try {
      const next = await action();
      moved.current = true;
      setStatus(next);
      setAnnounce(friendStatusLine(username, next));
      onChange?.(next);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(null);
    }
  }

  const ask = () =>
    run("ask", async () => {
      const body = token ? { token } : { username };
      const result = await api<FriendRequestResult>("/v1/friends/requests", {
        method: "POST",
        body: JSON.stringify(body),
      });
      return result.status === "friends" ? "friends" : "outgoing";
    });
  const drop = (key: "cancel" | "decline") =>
    run(key, async () => {
      await api(`/v1/friends/requests/${encodeURIComponent(username)}`, { method: "DELETE" });
      return "none";
    });
  const accept = () =>
    run("accept", async () => {
      await api(`/v1/friends/requests/${encodeURIComponent(username)}/accept`, { method: "POST" });
      return "friends";
    });

  // Nothing to do with yourself, or with someone who blocked you: their page says so (ADR 0027).
  if (status === "self" || status === "blocked_you") return null;
  const locked = busy !== null;

  return (
    <div className="flex flex-col items-start gap-1.5">
      <div
        ref={group}
        tabIndex={-1}
        className="flex flex-wrap items-center gap-2 rounded-full outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
      >
        {status === "signed-out" && (
          // A plain link, not next/link: signing in needs a full-page redirect, and a prefetch
          // would start a second OAuth round.
          <a
            href={`/api/auth/github?next=${encodeURIComponent(returnTo)}`}
            className={cx(buttonClass("primary", "sm"), "max-sm:min-h-11")}
          >
            <PlusIcon />
            Add friend
          </a>
        )}
        {status === "none" && (
          <Button
            variant="primary"
            size="sm"
            className="max-sm:min-h-11"
            busy={busy === "ask"}
            onClick={ask}
          >
            <PlusIcon />
            Add friend
          </Button>
        )}
        {status === "outgoing" && (
          <>
            <Pill>Request sent</Pill>
            <Button
              variant="quiet"
              size="sm"
              className="max-sm:min-h-11"
              busy={busy === "cancel"}
              aria-label={`Cancel your request to ${username}`}
              onClick={() => drop("cancel")}
            >
              Cancel
            </Button>
          </>
        )}
        {status === "incoming" && (
          <>
            <Button
              variant="primary"
              size="sm"
              className="max-sm:min-h-11"
              busy={busy === "accept"}
              disabled={locked}
              onClick={accept}
            >
              Accept {username}
            </Button>
            <Button
              variant="quiet"
              size="sm"
              className="max-sm:min-h-11"
              busy={busy === "decline"}
              disabled={locked}
              aria-label={`Decline ${username}`}
              onClick={() => drop("decline")}
            >
              Decline
            </Button>
          </>
        )}
        {status === "friends" && <Pill tone="win">Friends</Pill>}
        {status === "blocked" && (
          <span className="text-sm text-muted">
            You blocked {username}.{" "}
            <Link
              href="/settings#friends"
              className="font-semibold text-accent underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              Unblock in Settings
            </Link>
          </span>
        )}
      </div>
      <p role="status" className="sr-only">
        {announce}
      </p>
      {error && (
        <p role="alert" className="m-0 text-sm text-danger-text">
          {error}
        </p>
      )}
    </div>
  );
}

function PlusIcon() {
  return (
    <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24">
      <path
        d="M12 5v14M5 12h14"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
    </svg>
  );
}
