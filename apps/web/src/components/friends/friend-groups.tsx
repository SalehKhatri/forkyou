"use client";

import type { FriendBlockResult, FriendsResponse } from "@forkyou/shared";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  type Dispatch,
  Fragment,
  type ReactNode,
  type SetStateAction,
  useEffect,
  useRef,
  useState,
} from "react";
import { api } from "@/lib/api.client";
import { cx } from "@/lib/cx";
import { formatDate } from "@/lib/format";
import { announceFriendsChanged } from "@/lib/friend-events";
import { Avatar, Button, Notice } from "../ui";

type Person = FriendsResponse["friends"][number];
export type FriendPeople = Omit<FriendsResponse, "link">;
export type FriendGroup = "incoming" | "outgoing" | "friends" | "blocked";

/**
 * Your friends, requests and blocks (ADR 0030), in the groups asked for. The parent keeps `people`,
 * so a count elsewhere follows each change.
 */
export function FriendGroups({
  people: lists,
  setPeople: setLists,
  groups,
  label,
  headingLevel = 3,
  layout,
}: {
  people: FriendPeople;
  setPeople: Dispatch<SetStateAction<FriendPeople>>;
  groups: FriendGroup[];
  /** Names the list for screen readers, and the place focus lands when a row leaves. */
  label: string;
  /** Places the groups' parts; without it they're stacked in `groups` order. */
  layout?: (parts: Record<FriendGroup, ReactNode>) => ReactNode;
  /** The groups' headings: 2 on a page of their own, 3 inside a titled section. */
  headingLevel?: 2 | 3;
}) {
  // Which destructive action is waiting for a yes, and for whom: each has its own confirm.
  const [confirming, setConfirming] = useState<{
    kind: "remove" | "block";
    username: string;
  } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [announce, setAnnounce] = useState("");
  const [focusNext, setFocusNext] = useState<string | null>(null);
  const root = useRef<HTMLElement>(null);
  const router = useRouter();

  // The pressed button is usually replaced (a row leaves, a confirm opens): focus the control the
  // change named (`data-focus`), or this list.
  useEffect(() => {
    if (focusNext === null) return;
    const target =
      root.current?.querySelector<HTMLElement>(`[data-focus="${focusNext}"]`) ?? root.current;
    target?.focus();
    setFocusNext(null);
  }, [focusNext]);

  /**
   * Refreshes the page's server data after a change: Back and Forward reuse it, and would start
   * these lists from before it. The header's count is told too: your own changes send no event.
   */
  async function run(key: string, action: () => Promise<void>) {
    setBusy(key);
    setError(null);
    setNotice(null);
    try {
      await action();
      router.refresh();
      announceFriendsChanged();
    } catch (err) {
      // The message is the API's ("Friend not found"): say who it was about.
      const [verb, username] = key.split(":");
      setError(`Couldn't ${VERBS[verb ?? ""] ?? "change"} ${username}: ${(err as Error).message}`);
      // The pressed button is disabled while busy and may be gone: the message takes focus.
      setFocusNext("notice");
    } finally {
      setBusy(null);
    }
  }
  function announceAndFocus(message: string, focus = "list") {
    setAnnounce(message);
    setFocusNext(focus);
  }

  const locked = busy !== null;
  const show = (group: FriendGroup) => groups.includes(group);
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
      announceAndFocus(`You and ${p.username} are friends.`, `remove:${p.username}`);
    });
  const dropRequest = (p: Person, from: "incoming" | "outgoing") =>
    run(`drop:${p.username}`, async () => {
      await api(`/v1/friends/requests/${encodeURIComponent(p.username)}`, { method: "DELETE" });
      setLists((l) => ({ ...l, [from]: without(l[from], p.username) }));
      announceAndFocus(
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
      announceAndFocus(`Removed ${p.username}.`);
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
        announceAndFocus(`Blocked ${p.username}.`, `unblock:${p.username}`);
      } else {
        // Their request or your friendship ended just before, so there was nothing to block.
        const message = `${p.username} wasn't blocked: there's no longer a request or friendship between you.`;
        setNotice(message);
        announceAndFocus(message, "notice");
      }
    });
  const unblock = (p: Person) =>
    run(`unblock:${p.username}`, async () => {
      await api(`/v1/friends/blocks/${encodeURIComponent(p.username)}`, { method: "DELETE" });
      setLists((l) => ({ ...l, blocked: without(l.blocked, p.username) }));
      announceAndFocus(`Unblocked ${p.username}.`);
    });
  function openConfirm(kind: "remove" | "block", username: string) {
    setConfirming({ kind, username });
    setFocusNext(`keep:${username}`);
  }
  function closeConfirm() {
    if (confirming) setFocusNext(`${confirming.kind}:${confirming.username}`);
    setConfirming(null);
  }
  const keep = (p: Person) => (
    <Button
      size="sm"
      className="px-2.5!"
      disabled={locked}
      data-focus={`keep:${p.username}`}
      onClick={closeConfirm}
    >
      Keep
    </Button>
  );
  const blockConfirm = (p: Person, from: "incoming" | "friends") => (
    <div className="flex flex-wrap items-center gap-1 rounded-2xl bg-danger-soft p-3">
      <span className="min-w-0 flex-1 basis-48 pr-1.5 text-sm">
        Block <strong>{p.username}</strong>?{" "}
        {from === "incoming" ? "We decline their request" : "You stop being friends"}, they can't
        ask you again, and they'll see you've blocked them. Unblock any time under Blocked.
      </span>
      <Button
        variant="danger"
        size="sm"
        className="px-2.5!"
        busy={busy === `block:${p.username}`}
        disabled={locked}
        onClick={() => block(p)}
      >
        Block
      </Button>
      {keep(p)}
    </div>
  );

  // Each group as its own part, so a page can place them in different cards; the state, the
  // announcement and the notices stay here, mounted whichever parts show.
  const parts: Record<FriendGroup, ReactNode> = {
    incoming: show("incoming") ? (
      <PeopleList
        title="Requests for you"
        stack
        headingLevel={headingLevel}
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
              variant="danger-soft"
              size="sm"
              disabled={locked}
              aria-label={`Block ${p.username}`}
              data-focus={`block:${p.username}`}
              className="px-2.5!"
              onClick={() => openConfirm("block", p.username)}
            >
              Block
            </Button>
          </>
        )}
        confirming={confirming?.username ?? null}
        onEscape={closeConfirm}
        confirm={(p) => blockConfirm(p, "incoming")}
      />
    ) : null,
    outgoing: show("outgoing") ? (
      <PeopleList
        title="Requests you sent"
        emptyText={headingLevel === 2 ? "No requests waiting." : undefined}
        compact={headingLevel === 2}
        headingLevel={headingLevel}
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
    ) : null,
    friends: show("friends") ? (
      <PeopleList
        title="Your friends"
        emptyText={headingLevel === 2 ? "No friends yet." : undefined}
        pageSize={20}
        stack
        autoLoad
        people={lists.friends}
        when={(p) => `Since ${formatDate(p.since)}`}
        headingLevel={headingLevel}
        linked
        confirming={confirming?.username ?? null}
        onEscape={closeConfirm}
        confirm={(p) =>
          confirming?.kind === "block" ? (
            blockConfirm(p, "friends")
          ) : (
            <div className="flex flex-wrap items-center gap-1 rounded-2xl bg-danger-soft p-3">
              <span className="min-w-0 flex-1 basis-48 pr-1.5 text-sm">
                Remove <strong>{p.username}</strong> as a friend? They aren't told, and either of
                you can ask again.
              </span>
              <Button
                variant="danger"
                size="sm"
                className="px-2.5!"
                busy={busy === `remove:${p.username}`}
                disabled={locked}
                onClick={() => remove(p)}
              >
                Remove friend
              </Button>
              {keep(p)}
            </div>
          )
        }
        actions={(p) => (
          // Block looks like what it is; removing is quiet. Each still asks first.
          <>
            <Button
              variant="danger-soft"
              size="sm"
              className="px-2.5!"
              disabled={locked}
              aria-label={`Block ${p.username}`}
              data-focus={`block:${p.username}`}
              onClick={() => openConfirm("block", p.username)}
            >
              Block
            </Button>
            <Button
              variant="quiet"
              size="sm"
              className="px-2.5!"
              disabled={locked}
              aria-label={`Remove ${p.username} as a friend`}
              data-focus={`remove:${p.username}`}
              onClick={() => openConfirm("remove", p.username)}
            >
              Remove friend
            </Button>
          </>
        )}
      />
    ) : null,
    blocked: show("blocked") ? (
      <PeopleList
        title="Blocked"
        emptyText={headingLevel === 2 ? "You haven't blocked anyone." : undefined}
        compact={headingLevel === 2}
        headingLevel={headingLevel}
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
    ) : null,
  };

  return (
    <section
      ref={root}
      tabIndex={-1}
      aria-label={label}
      className="flex flex-col gap-5 rounded-lg outline-none focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent"
    >
      {/* Above the lists, where the action was, not below a page of them. */}
      {notice && (
        <Notice tabIndex={-1} data-focus="notice">
          {notice}
        </Notice>
      )}
      {error && (
        <Notice tone="danger" role="alert" tabIndex={-1} data-focus="notice">
          {error}
        </Notice>
      )}
      {layout ? layout(parts) : groups.map((g) => <Fragment key={g}>{parts[g]}</Fragment>)}
      <p role="status" className="sr-only">
        {announce}
      </p>
    </section>
  );
}

/**
 * Only friends' rows link to their profile, which friends see even when it's switched off (unless
 * staff hid it). Anyone else's page would show less than the row does, or a 404 if staff hid them.
 */
function PeopleList({
  title,
  people,
  when,
  actions,
  linked = false,
  confirming = null,
  confirm,
  headingLevel = 3,
  onEscape,
  autoLoad = false,
  stack = false,
  compact = false,
  pageSize = 5,
  emptyText,
}: {
  title: string;
  people: Person[];
  when: (p: Person) => string;
  actions: (p: Person) => ReactNode;
  headingLevel?: 2 | 3;
  /** Closes the open confirm, as Keep does. */
  onEscape?: () => void;
  /** Shows the next page on its own as you scroll near the end: for a long list, not a side card. */
  autoLoad?: boolean;
  /** On a phone, puts the actions on their own line: for rows with several. */
  stack?: boolean;
  /** A side card's smaller heading, as on the leaderboard's. */
  compact?: boolean;
  /** Rows shown at first and added per page: few where a list sits above the rest of the page. */
  pageSize?: number;
  /** Shown under the heading when nobody's in it; without it an empty list isn't shown at all. */
  emptyText?: string;
  linked?: boolean;
  confirming?: string | null;
  confirm?: (p: Person) => ReactNode;
}) {
  const [shown, setShown] = useState(pageSize);
  const list = useRef<HTMLUListElement>(null);
  const more = useRef<HTMLButtonElement>(null);
  const left = people.length - shown;
  function showMore(fromButton: boolean) {
    const first = shown;
    setShown((n) => n + pageSize);
    // From the button, move on to the first new row, since the button may go with the last page.
    if (fromButton)
      requestAnimationFrame(() =>
        // The row, not its first button: Enter twice mustn't accept or cancel a request.
        (list.current?.children[first] as HTMLElement | undefined)?.focus(),
      );
  }
  // biome-ignore lint/correctness/useExhaustiveDependencies: re-observes after each page and when the button first appears, since a button already in view sends no new event
  useEffect(() => {
    const el = more.current;
    if (!autoLoad || !el || typeof IntersectionObserver !== "function") return;
    const observer = new IntersectionObserver(
      ([entry]) => entry?.isIntersecting && setShown((n) => n + pageSize),
      { rootMargin: "0px 0px 300px 0px" },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [autoLoad, shown, left > 0]);

  if (people.length === 0 && !emptyText) return null;
  const Heading = headingLevel === 2 ? "h2" : "h3";
  return (
    <section aria-label={title} className="flex flex-col">
      <Heading
        className={
          headingLevel === 2 && !compact
            ? "pb-2 font-display text-[22px] font-extrabold tracking-[-0.02em]"
            : "pb-1 font-bold"
        }
      >
        {title} <span className="font-medium whitespace-nowrap text-muted">({people.length})</span>
      </Heading>
      {people.length === 0 && <p className="m-0 text-[15px] text-muted">{emptyText}</p>}
      <ul ref={list} className="m-0 list-none p-0">
        {people.slice(0, shown).map((p) => {
          const name = (
            <>
              <Avatar src={p.avatarUrl} name={p.username} size={32} />
              <span className="flex min-w-0 flex-col">
                <span className="font-semibold [overflow-wrap:break-word]">{p.username}</span>
                <span className="text-sm text-muted">{when(p)}</span>
              </span>
            </>
          );
          const confirmingThis = confirm && confirming === p.username;
          return (
            <li
              key={p.username}
              tabIndex={-1}
              className={cx(
                "flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-border py-3 outline-none focus-visible:rounded-lg focus-visible:outline-2 focus-visible:outline-accent",
                stack && "max-sm:flex-col max-sm:items-start",
              )}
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
                // Escape leaves it, as Keep does.
                <fieldset
                  aria-label={`Confirm for ${p.username}`}
                  className="m-0 min-w-0 basis-full border-0 p-0"
                  onKeyDown={(e) => {
                    if (e.key === "Escape") onEscape?.();
                  }}
                >
                  {confirm(p)}
                </fieldset>
              ) : (
                // ml-auto keeps actions in one right-hand column, also when they wrap under the name.
                <div
                  className={cx(
                    "ml-auto flex flex-wrap items-center gap-1",
                    stack && "max-sm:ml-0",
                  )}
                >
                  {actions(p)}
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {left > 0 && (
        // Also the trigger for loading as you scroll, and the way in from a keyboard.
        <Button ref={more} size="sm" className="mt-2 self-start" onClick={() => showMore(true)}>
          Show {Math.min(pageSize, left)} more
          <span className="sr-only"> of {title.toLowerCase()}</span>
        </Button>
      )}
    </section>
  );
}

/** What each action is called in an error that names who it was about. */
const VERBS: Record<string, string> = {
  accept: "accept",
  drop: "answer the request from",
  remove: "remove",
  block: "block",
  unblock: "unblock",
};
