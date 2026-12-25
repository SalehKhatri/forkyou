"use client";

import type { FriendBlockResult, FriendsResponse } from "@forkyou/shared";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  type Dispatch,
  type ReactNode,
  type SetStateAction,
  useEffect,
  useRef,
  useState,
} from "react";
import { api } from "@/lib/api.client";
import { formatDate } from "@/lib/format";
import { announceFriendsChanged } from "@/lib/friend-events";
import { Avatar, Button, Notice } from "../ui";

type Person = FriendsResponse["friends"][number];
export type FriendPeople = Omit<FriendsResponse, "link">;
export type FriendGroup = "incoming" | "outgoing" | "friends" | "blocked";

/**
 * Your friends, requests and blocks (ADR 0028), in the groups asked for. The parent keeps `people`,
 * so a count elsewhere follows each change and a reopened dialog shows the latest lists.
 */
export function FriendGroups({
  people: lists,
  setPeople: setLists,
  groups,
  label,
  empty,
}: {
  people: FriendPeople;
  setPeople: Dispatch<SetStateAction<FriendPeople>>;
  groups: FriendGroup[];
  /** Names the list for screen readers, and the place focus lands when a row leaves. */
  label: string;
  empty?: ReactNode;
}) {
  const [confirming, setConfirming] = useState<string | null>(null);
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
      setError((err as Error).message);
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
        announceAndFocus(message);
      }
    });
  const unblock = (p: Person) =>
    run(`unblock:${p.username}`, async () => {
      await api(`/v1/friends/blocks/${encodeURIComponent(p.username)}`, { method: "DELETE" });
      setLists((l) => ({ ...l, blocked: without(l.blocked, p.username) }));
      announceAndFocus(`Unblocked ${p.username}.`);
    });
  function openConfirm(username: string) {
    setConfirming(username);
    setFocusNext(`keep:${username}`);
  }
  function closeConfirm(username: string) {
    setConfirming(null);
    setFocusNext(`remove:${username}`);
  }

  const nobody = groups.every((g) => lists[g].length === 0);

  return (
    <section
      ref={root}
      tabIndex={-1}
      aria-label={label}
      className="flex flex-col gap-5 rounded-lg outline-none focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent"
    >
      {nobody && empty}
      {show("incoming") && (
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
      )}
      {show("outgoing") && (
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
      )}
      {show("friends") && (
        <PeopleList
          title="Your friends"
          people={lists.friends}
          when={(p) => `Friends since ${formatDate(p.since)}`}
          linked
          confirming={confirming}
          confirm={(p) => (
            <div className="flex flex-wrap items-center gap-1 rounded-2xl bg-danger-soft p-3">
              <span className="min-w-0 flex-1 basis-48 pr-1.5 text-sm">
                Remove <strong>{p.username}</strong>? They aren't told. Block them too and they
                can't ask again.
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
            // Quiet, though red: it's on every friend's row, and the confirm guards it.
            <Button
              variant="quiet"
              size="sm"
              className="text-danger-text!"
              disabled={locked}
              aria-label={`Remove ${p.username}`}
              data-focus={`remove:${p.username}`}
              onClick={() => openConfirm(p.username)}
            >
              Remove
            </Button>
          )}
        />
      )}
      {show("blocked") && (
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
      )}

      <p role="status" className="sr-only">
        {announce}
      </p>
      {notice && <Notice>{notice}</Notice>}
      {error && (
        <Notice tone="danger" role="alert">
          {error}
        </Notice>
      )}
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
}: {
  title: string;
  people: Person[];
  when: (p: Person) => string;
  actions: (p: Person) => ReactNode;
  linked?: boolean;
  confirming?: string | null;
  confirm?: (p: Person) => ReactNode;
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
                // ml-auto keeps actions in one right-hand column, also when they wrap under the name.
                <div className="ml-auto flex flex-wrap items-center gap-1">{actions(p)}</div>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
