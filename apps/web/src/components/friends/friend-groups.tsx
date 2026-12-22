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
/** Your people, without the friend link. */
export type FriendPeople = Omit<FriendsResponse, "link">;
export type FriendGroup = "incoming" | "outgoing" | "friends" | "blocked";

/**
 * The people side of friends (ADR 0027), in whichever groups you ask for: requests for you,
 * requests you sent, your friends, the people you blocked. Your profile's friends dialog shows the
 * first three; Settings shows Blocked. Every change saves at once, one at a time.
 *
 * The parent keeps `people`, so a count elsewhere follows each change, and a dialog that unmounts
 * this list when it closes shows the latest lists when it opens again.
 *
 * The button you press is usually replaced (a row leaves, a confirm opens), so each change names
 * the control to focus next (`data-focus`), falling back to this list itself, and says what
 * happened in a live region for screen readers.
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
  /** Shown when every group asked for is empty. */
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

  useEffect(() => {
    if (focusNext === null) return;
    const target =
      root.current?.querySelector<HTMLElement>(`[data-focus="${focusNext}"]`) ?? root.current;
    target?.focus();
    setFocusNext(null);
  }, [focusNext]);

  /**
   * Runs one change, keyed so only its own button shows as busy; the rest wait for it. After it
   * saves, the page's server data is refreshed: Back and Forward reuse it, and would otherwise
   * start these lists (and a count beside them) from before the change. The header's count hears
   * about it too, since no live event comes back for your own changes.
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
  /** After a change: what screen readers hear, and what to focus (this list if it's gone). */
  function done(message: string, focus = "list") {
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
 * One group of people with their avatar, when it started, and what you can do. Friends link to
 * their profile, which friends can see even when it's switched off (unless staff hid the account).
 * Anyone else's rows aren't links: the page would show them less than this row does (a private
 * page, ADR 0027), or a 404 if staff hid them. The row named by `confirming` shows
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
