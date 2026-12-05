"use client";

import type { ReviewQueueEntry } from "@forkyou/shared";
import Link from "next/link";
import { type FormEvent, useState } from "react";
import { api } from "@/lib/api.client";
import { cx } from "@/lib/cx";
import { formatDuration } from "@/lib/format";
import { flagText } from "@/lib/review";
import { Ember } from "../ember";
import { Avatar, Button, buttonClass, Card, Notice, TextArea } from "../ui";
import { HideForm } from "./hide-form";

const FLAG_STYLE = {
  no_breaks: "border-win/40 bg-win-soft text-fg",
  sudden_jump: "border-accent/30 bg-accent-soft text-fg",
} as const;

/**
 * Accounts whose last 7 days look unusual. A flag only asks a person to look: nothing happens to
 * an account until someone dismisses its flags or hides it.
 */
export function ReviewQueue({ entries }: { entries: ReviewQueueEntry[] }) {
  const [left, setLeft] = useState(entries);
  const [open, setOpen] = useState<{ username: string; form: "dismiss" | "hide" } | null>(null);
  const [done, setDone] = useState<string | null>(null);

  function finish(username: string, what: string) {
    setLeft((all) => all.filter((e) => e.username !== username));
    setOpen(null);
    setDone(what);
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="m-0 max-w-180 text-base text-muted">
          Accounts whose last 7 days look unusual. A flag only asks for a person to look: nothing
          happens to an account until someone acts.
        </p>
        <span className="text-[13px] text-muted">Sorted by time this week</span>
      </div>
      <p role="status" className="m-0 empty:hidden">
        {done}
      </p>

      {left.length === 0 ? (
        <Card className="flex flex-col items-center gap-3 px-6 py-10 text-center">
          <Ember
            size={96}
            label="Ember"
            lines={[{ mood: "sleep", text: "Nothing looks off this week." }]}
          />
          <h2 className="font-display text-[22px] font-extrabold tracking-[-0.02em]">
            Nothing to review
          </h2>
        </Card>
      ) : (
        left.map((e) => (
          <Card
            key={e.username}
            aria-labelledby={`q-${e.username}`}
            className="flex flex-col gap-3.5 px-5.5 py-5"
          >
            <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
              <Avatar src={e.avatarUrl} name={e.username} size={40} />
              <div className="flex min-w-0 flex-[1_1_200px] flex-col gap-0.5">
                <h3 id={`q-${e.username}`} className="text-[17px] font-bold">
                  {e.username}
                </h3>
                <span className="text-sm text-muted">
                  <span className="font-display font-bold text-fg tabular-nums">
                    {formatDuration(e.weekSeconds)}
                  </span>{" "}
                  in the last 7 days
                </span>
              </div>
              <div className="flex flex-wrap gap-2">
                <Link
                  href={`/admin?tab=accounts&user=${encodeURIComponent(e.username)}`}
                  className={buttonClass("secondary", "sm")}
                >
                  Open account
                </Link>
                <Button
                  size="sm"
                  onClick={() => setOpen({ username: e.username, form: "dismiss" })}
                >
                  Looks fine
                </Button>
                <Button
                  size="sm"
                  variant="danger-soft"
                  onClick={() => setOpen({ username: e.username, form: "hide" })}
                >
                  Hide from board
                </Button>
              </div>
            </div>
            <ul className="m-0 flex list-none flex-wrap gap-2 p-0">
              {e.flags.map((f) => {
                const t = flagText(f);
                return (
                  <li
                    key={f.kind}
                    className={cx(
                      "rounded-xl border px-3 py-1.75 text-sm leading-snug",
                      FLAG_STYLE[f.kind],
                    )}
                  >
                    <strong>{t.title}</strong> {t.text}
                  </li>
                );
              })}
            </ul>
            {open?.username === e.username && open.form === "dismiss" && (
              <DismissForm
                username={e.username}
                onDone={() => finish(e.username, `${e.username}'s flags were dismissed.`)}
                onCancel={() => setOpen(null)}
              />
            )}
            {open?.username === e.username && open.form === "hide" && (
              <HideForm
                username={e.username}
                onDone={() => finish(e.username, `${e.username} was hidden from the board.`)}
                onCancel={() => setOpen(null)}
              />
            )}
          </Card>
        ))
      )}
    </div>
  );
}

/** "Looks fine": takes the account's current flags out of the queue, with an optional note. */
function DismissForm({
  username,
  onDone,
  onCancel,
}: {
  username: string;
  onDone: () => void;
  onCancel: () => void;
}) {
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api(`/v1/staff/users/${encodeURIComponent(username)}/review-dismiss`, {
        method: "POST",
        body: JSON.stringify(note.trim() ? { note } : {}),
      });
      onDone();
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-2.5 rounded-2xl bg-bg p-4">
      <TextArea
        label="Note for the audit log (optional)"
        placeholder="e.g. Hackathon weekend, sessions look real."
        maxLength={500}
        rows={2}
        value={note}
        onChange={(e) => setNote(e.target.value)}
      />
      {error && (
        <Notice tone="danger" role="alert">
          {error}
        </Notice>
      )}
      <div className="flex gap-2">
        <Button type="submit" variant="primary" busy={busy}>
          Dismiss flags
        </Button>
        <Button type="button" variant="quiet" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
