"use client";

import type { FriendLinkCreated, FriendsResponse } from "@forkyou/shared";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { api } from "@/lib/api.client";
import { formatDate } from "@/lib/format";
import { Button, Card, Notice } from "../ui";
import { FriendGroups } from "./friend-groups";

/**
 * Settings → Friends (ADR 0017): your friend link and the people you've blocked. Requests and
 * friends are on your profile (`FriendsDialog`). A new link is shown once, as an API key is, since
 * only its hash is kept; making another stops the old one working.
 */
export function FriendsSettings({ initial }: { initial: FriendsResponse }) {
  const { link: initialLink, ...initialPeople } = initial;
  const [link, setLink] = useState(initialLink);
  const [people, setPeople] = useState(initialPeople);
  const [created, setCreated] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [announce, setAnnounce] = useState("");
  const [focusNext, setFocusNext] = useState<string | null>(null);
  const card = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (focusNext === null) return;
    card.current?.querySelector<HTMLElement>(`[data-focus="${focusNext}"]`)?.focus();
    setFocusNext(null);
  }, [focusNext]);

  /** Runs one change to the link; its button shows as busy and the other waits. */
  async function run(key: string, action: () => Promise<void>) {
    setBusy(key);
    setError(null);
    try {
      await action();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(null);
    }
  }

  const locked = busy !== null;
  const makeLink = () =>
    run("link", async () => {
      const { token } = await api<FriendLinkCreated>("/v1/me/friend-link", { method: "POST" });
      setCreated(`${window.location.origin}/f/${token}`);
      setCopied(false);
      setLink({ createdAt: new Date().toISOString() });
      setAnnounce("Copy your link now. You won't see it again.");
      setFocusNext("copy");
    });
  const turnOffLink = () =>
    run("link-off", async () => {
      await api("/v1/me/friend-link", { method: "DELETE" });
      setCreated(null);
      setLink(null);
      setAnnounce("Your friend link is off.");
      setFocusNext("make-link");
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

  return (
    <Card ref={card} id="friends" aria-labelledby="friends-title" className="flex flex-col gap-5">
      <div className="flex flex-col gap-1.5">
        <h2 id="friends-title" className="font-display text-2xl font-extrabold tracking-[-0.02em]">
          Friends
        </h2>
        <p className="text-[15px] text-muted">
          Friends race you on a board of your own and see your profile even when it's off. Your
          requests and friends are on{" "}
          <Link
            href="/dashboard"
            className="font-semibold text-fg underline underline-offset-2 hover:text-accent"
          >
            your profile
          </Link>
          .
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
              {link
                ? `On since ${formatDate(link.createdAt)}. A new link stops this one working.`
                : "Anyone you send it to can send you a request."}
            </p>
            <div className="flex flex-wrap gap-2.5">
              <Button
                variant={link ? "secondary" : "primary"}
                size="sm"
                busy={busy === "link"}
                disabled={locked}
                data-focus="make-link"
                onClick={makeLink}
              >
                {link ? "Make a new link" : "Make a friend link"}
              </Button>
              {link && (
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

      <FriendGroups
        people={people}
        setPeople={setPeople}
        groups={["blocked"]}
        label="People you blocked"
        empty={<p className="m-0 text-sm text-muted">You haven't blocked anyone.</p>}
      />

      <p role="status" className="sr-only">
        {announce}
      </p>
      {error && (
        <Notice tone="danger" role="alert">
          {error}
        </Notice>
      )}
    </Card>
  );
}
