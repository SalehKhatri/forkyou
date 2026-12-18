"use client";

import type { FriendBlockResult, FriendLinkCreated, FriendsResponse } from "@forkyou/shared";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { api } from "@/lib/api.client";
import { formatDate } from "@/lib/format";
import { Avatar, Button, Card, Notice } from "../ui";

type Person = FriendsResponse["friends"][number];

/**
 * Settings → Friends (ADR 0017): requests waiting on either side, your friends, the people you've
 * blocked, and your friend link. Every change saves at once, one at a time. A new link is shown
 * once, as an API key is, since only its hash is kept; making another stops the old one working.
 *
 * The button you press is usually replaced (a row leaves, a confirm opens), so each change names
 * the control to focus next (`data-focus`), falling back to the card's heading, and says what
 * happened in a live region for screen readers.
 */
export function FriendsSettings({ initial }: { initial: FriendsResponse }) {
  const [lists, setLists] = useState(initial);
  const [created, setCreated] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [confirming, setConfirming] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [announce, setAnnounce] = useState("");
  const [focusNext, setFocusNext] = useState<string | null>(null);
  const card = useRef<HTMLDivElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (focusNext === null) return;
    const target =
      card.current?.querySelector<HTMLElement>(`[data-focus="${focusNext}"]`) ?? heading.current;
    target?.focus();
    setFocusNext(null);
  }, [focusNext]);

  /** Runs one change, keyed so only its own button shows as busy; the rest wait for it. */
  async function run(key: string, action: () => Promise<void>) {
    setBusy(key);
    setError(null);
    setNotice(null);
    try {
      await action();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(null);
    }
  }
  /** After a change: what screen readers hear, and what to focus (the heading if it's gone). */
  function done(message: string, focus = "heading") {
    setAnnounce(message);
    setFocusNext(focus);
  }

  const locked = busy !== null;
  const without = (people: Person[], username: string) =>
    people.filter((p) => p.username !== username);
  const path = (username: string) => `/v1/friends/${encodeURIComponent(username)}`;
  const today = () => new Date().toISOString();

  const accept = (p: Person) =>
    run(`accept:${p.username}`, async () => {
      await api(`/v1/friends/requests/${encodeURIComponent(p.username)}/accept`, {
        method: "POST",
      });
      setLists((l) => ({
        ...l,
        incoming: without(l.incoming, p.username),
        friends: [{ ...p, since: today() }, ...l.friends],
      }));
      done(`You and ${p.username} are friends.`, `remove:${p.username}`);
    });
  const dropRequest = (p: Person, from: "incoming" | "outgoing") =>
    run(`drop:${p.username}`, async () => {
      await api(`/v1/friends/requests/${encodeURIComponent(p.username)}`, { method: "DELETE" });
      setLists((l) => ({ ...l, [from]: without(l[from], p.username) }));
      done(
        from === "incoming"
          ? `Declined ${p.username}.`
          : `Cancelled your request to ${p.username}.`,
      );
    });
  const remove = (p: Person) =>
    run(`remove:${p.username}`, async () => {
      await api(path(p.username), { method: "DELETE" });
      setLists((l) => ({ ...l, friends: without(l.friends, p.username) }));
      setConfirming(null);
      done(`Removed ${p.username}.`);
    });
  const block = (p: Person) =>
    run(`block:${p.username}`, async () => {
      const { blocked } = await api<FriendBlockResult>("/v1/friends/blocks", {
        method: "POST",
        body: JSON.stringify({ username: p.username }),
      });
      setLists((l) => ({
        ...l,
        friends: without(l.friends, p.username),
        incoming: without(l.incoming, p.username),
        outgoing: without(l.outgoing, p.username),
        blocked: blocked ? [{ ...p, since: today() }, ...l.blocked] : l.blocked,
      }));
      setConfirming(null);
      if (blocked) {
        done(`Blocked ${p.username}.`, `unblock:${p.username}`);
      } else {
        // Their request or your friendship ended just before, so there was nothing to block.
        const message = `${p.username} wasn't blocked: there's no longer a request or friendship between you.`;
        setNotice(message);
        done(message);
      }
    });
  const unblock = (p: Person) =>
    run(`unblock:${p.username}`, async () => {
      await api(`/v1/friends/blocks/${encodeURIComponent(p.username)}`, { method: "DELETE" });
      setLists((l) => ({ ...l, blocked: without(l.blocked, p.username) }));
      done(`Unblocked ${p.username}.`);
    });
  const makeLink = () =>
    run("link", async () => {
      const { token } = await api<FriendLinkCreated>("/v1/me/friend-link", { method: "POST" });
      setCreated(`${window.location.origin}/f/${token}`);
      setCopied(false);
      setLists((l) => ({ ...l, link: { createdAt: today() } }));
      done("Copy your link now. You won't see it again.", "copy");
    });
  const turnOffLink = () =>
    run("link-off", async () => {
      await api("/v1/me/friend-link", { method: "DELETE" });
      setCreated(null);
      setLists((l) => ({ ...l, link: null }));
      done("Your friend link is off.", "make-link");
    });
  async function copy(url: string) {
    await navigator.clipboard.writeText(url);
    setCopied(true);
    setAnnounce("Copied.");
  }
  function closeLink() {
    setCreated(null);
    setFocusNext("make-link");
  }
  function openConfirm(username: string) {
    setConfirming(username);
    setFocusNext(`keep:${username}`);
  }
  function closeConfirm(username: string) {
    setConfirming(null);
    setFocusNext(`remove:${username}`);
  }

  const nobody =
    lists.friends.length + lists.incoming.length + lists.outgoing.length + lists.blocked.length ===
    0;

  return (
    <Card ref={card} id="friends" aria-labelledby="friends-title" className="flex flex-col gap-5">
      <div className="flex flex-col gap-1.5">
        <h2
          ref={heading}
          id="friends-title"
          tabIndex={-1}
          className="rounded-lg font-display text-2xl font-extrabold tracking-[-0.02em] outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        >
          Friends
        </h2>
        <p className="text-[15px] text-muted">
          Friends race you on a board of your own and see your profile even when it's off. Both of
          you have to say yes.
        </p>
      </div>

      <section aria-labelledby="link-title" className="flex flex-col gap-3 rounded-2xl bg-bg p-4">
        <h3 id="link-title" className="font-bold">
          Your friend link
        </h3>
        {created ? (
          // Shown once, like a new API key, so it looks like one.
          <div className="flex flex-col gap-3 rounded-2xl border border-win bg-win-soft p-3 sm:p-4">
            <p className="m-0 font-bold">Copy your link now. You won't see it again.</p>
            <code className="rounded-xl border border-border bg-surface px-3.5 py-2.5 font-mono text-sm break-all">
              {created}
            </code>
            <div className="flex flex-wrap items-center gap-2.5">
              <Button variant="primary" size="sm" data-focus="copy" onClick={() => copy(created)}>
                {copied ? "Copied" : "Copy link"}
              </Button>
              <Button size="sm" onClick={closeLink}>
                Done
              </Button>
            </div>
            <p className="m-0 text-[13px] text-win-text">
              Anyone with it can send you a request. A new link stops this one working.
            </p>
          </div>
        ) : (
          <>
            <p className="m-0 text-sm text-muted">
              {lists.link
                ? `On since ${formatDate(lists.link.createdAt)}. A new link stops this one working.`
                : "Anyone you send it to can send you a request."}
            </p>
            <div className="flex flex-wrap gap-2.5">
              <Button
                variant={lists.link ? "secondary" : "primary"}
                size="sm"
                busy={busy === "link"}
                disabled={locked}
                data-focus="make-link"
                onClick={makeLink}
              >
                {lists.link ? "Make a new link" : "Make a friend link"}
              </Button>
              {lists.link && (
                <Button
                  variant="quiet"
                  size="sm"
                  busy={busy === "link-off"}
                  disabled={locked}
                  onClick={turnOffLink}
                >
                  Turn it off
                </Button>
              )}
            </div>
          </>
        )}
      </section>

      {nobody && (
        <p className="m-0 text-[15px] text-muted">
          No friends yet. Send someone your link, or press Add friend on their profile.
        </p>
      )}

      <PeopleList
        title="Requests for you"
        people={lists.incoming}
        when={(p) => `Asked ${formatDate(p.since)}`}
        actions={(p) => (
          <>
            {/* Tighter quiet buttons, so all three fit on one line on a 320 px phone. */}
            <Button
              variant="primary"
              size="sm"
              busy={busy === `accept:${p.username}`}
              disabled={locked}
              aria-label={`Accept ${p.username}`}
              onClick={() => accept(p)}
            >
              Accept
            </Button>
            <Button
              variant="quiet"
              size="sm"
              busy={busy === `drop:${p.username}`}
              disabled={locked}
              aria-label={`Decline ${p.username}`}
              className="px-2.5!"
              onClick={() => dropRequest(p, "incoming")}
            >
              Decline
            </Button>
            <Button
              variant="quiet"
              size="sm"
              busy={busy === `block:${p.username}`}
              disabled={locked}
              aria-label={`Block ${p.username}`}
              className="px-2.5!"
              onClick={() => block(p)}
            >
              Block
            </Button>
          </>
        )}
      />
      <PeopleList
        title="Requests you sent"
        people={lists.outgoing}
        when={(p) => `Sent ${formatDate(p.since)}`}
        actions={(p) => (
          <Button
            variant="quiet"
            size="sm"
            busy={busy === `drop:${p.username}`}
            disabled={locked}
            aria-label={`Cancel your request to ${p.username}`}
            onClick={() => dropRequest(p, "outgoing")}
          >
            Cancel
          </Button>
        )}
      />
      <PeopleList
        title="Your friends"
        people={lists.friends}
        when={(p) => `Friends since ${formatDate(p.since)}`}
        linked
        confirming={confirming}
        confirm={(p) => (
          <div className="flex flex-wrap items-center gap-1 rounded-2xl bg-danger-soft p-3">
            <span className="min-w-0 flex-1 basis-48 pr-1.5 text-sm">
              Remove <strong>{p.username}</strong>? They aren't told. Block them too and they can't
              ask again.
            </span>
            <Button
              variant="danger"
              size="sm"
              className="px-2.5!"
              busy={busy === `remove:${p.username}`}
              disabled={locked}
              onClick={() => remove(p)}
            >
              Remove
            </Button>
            <Button
              variant="quiet"
              size="sm"
              className="px-2.5!"
              busy={busy === `block:${p.username}`}
              disabled={locked}
              aria-label={`Block ${p.username}`}
              onClick={() => block(p)}
            >
              Block
            </Button>
            <Button
              size="sm"
              className="px-2.5!"
              disabled={locked}
              data-focus={`keep:${p.username}`}
              onClick={() => closeConfirm(p.username)}
            >
              Keep
            </Button>
          </div>
        )}
        actions={(p) => (
          <Button
            variant="danger-soft"
            size="sm"
            disabled={locked}
            aria-label={`Remove ${p.username}`}
            data-focus={`remove:${p.username}`}
            onClick={() => openConfirm(p.username)}
          >
            Remove
          </Button>
        )}
      />
      <PeopleList
        title="Blocked"
        people={lists.blocked}
        when={(p) => `Blocked ${formatDate(p.since)}`}
        actions={(p) => (
          <Button
            variant="quiet"
            size="sm"
            busy={busy === `unblock:${p.username}`}
            disabled={locked}
            aria-label={`Unblock ${p.username}`}
            data-focus={`unblock:${p.username}`}
            onClick={() => unblock(p)}
          >
            Unblock
          </Button>
        )}
      />

      <p role="status" className="sr-only">
        {announce}
      </p>
      {notice && <Notice>{notice}</Notice>}
      {error && (
        <Notice tone="danger" role="alert">
          {error}
        </Notice>
      )}
    </Card>
  );
}

/**
 * One group of people with their avatar, when it started, and what you can do. Friends link to
 * their profile, which friends can see even when it's switched off (unless staff hid the account);
 * anyone else's may be off, so it isn't a link that would 404. The row named by `confirming` shows
 * `confirm` across its full width instead of its actions.
 */
function PeopleList({
  title,
  people,
  when,
  actions,
  linked = false,
  confirming = null,
  confirm,
}: {
  title: string;
  people: Person[];
  when: (p: Person) => string;
  actions: (p: Person) => React.ReactNode;
  linked?: boolean;
  confirming?: string | null;
  confirm?: (p: Person) => React.ReactNode;
}) {
  if (people.length === 0) return null;
  return (
    <section aria-label={title} className="flex flex-col">
      <h3 className="pb-1 font-bold">
        {title} <span className="font-medium text-muted">({people.length})</span>
      </h3>
      <ul className="m-0 list-none p-0">
        {people.map((p) => {
          const name = (
            <>
              <Avatar src={p.avatarUrl} name={p.username} size={32} />
              <span className="flex min-w-0 flex-col">
                <span className="truncate font-semibold">{p.username}</span>
                <span className="text-sm text-muted">{when(p)}</span>
              </span>
            </>
          );
          const confirmingThis = confirm && confirming === p.username;
          return (
            <li
              key={p.username}
              className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-border py-3"
            >
              {linked ? (
                <Link
                  href={`/u/${encodeURIComponent(p.username)}`}
                  className="flex min-w-0 items-center gap-3 rounded-lg hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                >
                  {name}
                </Link>
              ) : (
                <span className="flex min-w-0 items-center gap-3">{name}</span>
              )}
              {confirmingThis ? (
                <div className="basis-full">{confirm(p)}</div>
              ) : (
                <div className="flex flex-wrap items-center gap-1">{actions(p)}</div>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
