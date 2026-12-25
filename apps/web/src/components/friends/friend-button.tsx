"use client";

import type { FriendBlockResult, FriendRequestResult, FriendStatus } from "@forkyou/shared";
import * as Menu from "@radix-ui/react-dropdown-menu";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { api } from "@/lib/api.client";
import { cx } from "@/lib/cx";
import { friendStatusLine } from "@/lib/friends";
import { Button, buttonClass, Pill } from "../ui";
import { BlockConfirmText, ConfirmStrip, RemoveConfirmText } from "./friend-confirm";

type Status = FriendStatus["status"];

/**
 * "Add friend" and the steps after it, and Remove or Block once you're friends (ADR 0030). After
 * either, the page reloads to show what a non-friend sees, unless `askable` is false.
 */
export function FriendButton({
  username,
  initial,
  returnTo,
  onChange,
  askable = true,
  centered = false,
}: {
  username: string;
  initial: Status | "signed-out";
  returnTo: string;
  onChange?: (status: Status) => void;
  /** False where they can't be asked (a staff-hidden friend): no Add friend once you aren't. */
  askable?: boolean;
  /** In a centred card: the buttons centre, the confirm's text still reads left-aligned. */
  centered?: boolean;
}) {
  const router = useRouter();
  const [status, setStatus] = useState(initial);
  const [busy, setBusy] = useState<
    "ask" | "cancel" | "accept" | "decline" | "remove" | "block" | null
  >(null);
  const [confirming, setConfirming] = useState<"remove" | "block" | null>(null);
  const more = useRef<HTMLButtonElement>(null);
  const keep = useRef<HTMLButtonElement>(null);
  const alert = useRef<HTMLParagraphElement>(null);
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

  // Opening a confirm moves focus into it, as on the Friends page: on the next frame, as the menu
  // holds focus inside itself until it has closed.
  useEffect(() => {
    if (!confirming) return;
    const frame = requestAnimationFrame(() => keep.current?.focus());
    return () => cancelAnimationFrame(frame);
  }, [confirming]);

  async function run(
    key: NonNullable<typeof busy>,
    action: () => Promise<Status>,
    said?: (next: Status) => string,
  ) {
    setBusy(key);
    setError(null);
    try {
      const next = await action();
      moved.current = true;
      setConfirming(null);
      setStatus(next);
      setAnnounce(said?.(next) ?? friendStatusLine(username, next));
      onChange?.(next);
    } catch (err) {
      const message = (err as Error).message;
      setError(
        key === "remove" || key === "block" ? `Couldn't ${key} ${username}: ${message}` : message,
      );
      if (key === "remove" || key === "block") requestAnimationFrame(() => alert.current?.focus());
    } finally {
      setBusy(null);
    }
  }

  const ask = () =>
    run("ask", async () => {
      const result = await api<FriendRequestResult>("/v1/friends/requests", {
        method: "POST",
        body: JSON.stringify({ username }),
      });
      return result.status === "friends" ? "friends" : "outgoing";
    });
  const drop = (key: "cancel" | "decline") =>
    run(key, async () => {
      await api(`/v1/friends/requests/${encodeURIComponent(username)}`, { method: "DELETE" });
      return "none";
    });
  const leave = (key: "remove" | "block") =>
    run(
      key,
      async () => {
        if (key === "remove") {
          await api(`/v1/friends/${encodeURIComponent(username)}`, { method: "DELETE" });
        } else {
          const { blocked } = await api<FriendBlockResult>("/v1/friends/blocks", {
            method: "POST",
            body: JSON.stringify({ username }),
          });
          // Your friendship ended just before, so there was nothing to block.
          if (!blocked) {
            throw new Error("there's no longer a friendship between you.");
          }
        }
        if (askable) router.refresh();
        return key === "remove" ? "none" : "blocked";
      },
      (next) =>
        next === "none" ? `You're no longer friends with ${username}.` : `You blocked ${username}.`,
    );
  function closeConfirm() {
    setConfirming(null);
    more.current?.focus();
  }
  const accept = () =>
    run("accept", async () => {
      await api(`/v1/friends/requests/${encodeURIComponent(username)}/accept`, { method: "POST" });
      return "friends";
    });

  // Nothing to do with yourself, or with someone who blocked you: their page says so.
  if (status === "self" || status === "blocked_you") return null;
  const locked = busy !== null;

  return (
    <div className={cx("flex flex-col gap-1.5", centered ? "items-center" : "items-start")}>
      <div
        ref={group}
        tabIndex={-1}
        className={cx(
          "flex flex-wrap items-center gap-2 rounded-full outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
          centered && "justify-center",
        )}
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
        {status === "none" && !askable && (
          <span className="text-sm text-muted">You're no longer friends with {username}.</span>
        )}
        {status === "none" && askable && (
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
        {status === "friends" && (
          <>
            <Pill tone="win">Friends</Pill>
            <Menu.Root>
              <Menu.Trigger
                ref={more}
                disabled={locked}
                aria-label={`More for ${username}`}
                className={cx(
                  buttonClass("quiet", "sm"),
                  "px-2.5! max-sm:min-h-11 max-sm:min-w-11",
                )}
              >
                <MoreIcon />
              </Menu.Trigger>
              <Menu.Portal>
                <Menu.Content
                  align="start"
                  sideOffset={6}
                  collisionPadding={8}
                  // Focus goes into the confirm the item opens, not back to this button.
                  onCloseAutoFocus={(e) => e.preventDefault()}
                  className="z-50 flex min-w-[180px] flex-col rounded-2xl border border-border bg-surface p-1.5 text-fg shadow-card"
                >
                  <Menu.Item className={`${item} text-fg`} onSelect={() => setConfirming("remove")}>
                    Remove friend
                  </Menu.Item>
                  <Menu.Item
                    className={`${item} text-danger-text`}
                    onSelect={() => setConfirming("block")}
                  >
                    Block
                  </Menu.Item>
                </Menu.Content>
              </Menu.Portal>
            </Menu.Root>
          </>
        )}
        {status === "blocked" && (
          <span className="text-sm text-muted">
            You blocked {username}.{" "}
            <Link
              href="/friends"
              className="font-semibold text-accent underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              Unblock on your Friends page
            </Link>
          </span>
        )}
      </div>
      {status === "friends" && confirming && (
        <fieldset
          aria-label={`Confirm for ${username}`}
          className="m-0 w-full max-w-md border-0 p-0 text-left"
          onKeyDown={(e) => {
            if (e.key === "Escape" && !locked) closeConfirm();
          }}
        >
          <ConfirmStrip
            text={
              confirming === "block" ? (
                <BlockConfirmText username={username} from="friends" />
              ) : (
                <RemoveConfirmText username={username} />
              )
            }
          >
            <Button
              variant="danger"
              size="sm"
              className="px-2.5!"
              busy={busy === confirming}
              disabled={locked}
              onClick={() => leave(confirming)}
            >
              {confirming === "block" ? "Block" : "Remove friend"}
            </Button>
            <Button
              ref={keep}
              size="sm"
              className="px-2.5!"
              disabled={locked}
              onClick={closeConfirm}
            >
              Keep
            </Button>
          </ConfirmStrip>
        </fieldset>
      )}
      <p role="status" className="sr-only">
        {announce}
      </p>
      {error && (
        <p
          ref={alert}
          tabIndex={-1}
          role="alert"
          className="m-0 text-sm text-danger-text outline-none"
        >
          {error}
        </p>
      )}
    </div>
  );
}

// No text colour here, so the danger item's own one applies.
const item =
  "flex min-h-10 cursor-pointer items-center rounded-[10px] px-3 text-[15px] outline-none select-none data-[highlighted]:bg-surface-2";

function MoreIcon() {
  return (
    <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
      <circle cx="5" cy="12" r="2" />
      <circle cx="12" cy="12" r="2" />
      <circle cx="19" cy="12" r="2" />
    </svg>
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
