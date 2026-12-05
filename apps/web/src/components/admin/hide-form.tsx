"use client";

import { type FormEvent, useState } from "react";
import { api } from "@/lib/api.client";
import { Button, Checkbox, Notice, TextArea } from "../ui";

type HideFormProps = {
  username: string;
  onDone: () => void;
  onCancel: () => void;
};

/**
 * Hiding someone from the board (ADR 0007): a reason is required, and showing it to them is a
 * choice (ADR 0008). It's in their data export either way. The API refuses if they outrank you,
 * and that refusal is shown here.
 */
export function HideForm({ username, onDone, onCancel }: HideFormProps) {
  const [reason, setReason] = useState("");
  const [showReason, setShowReason] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api(`/v1/staff/users/${encodeURIComponent(username)}/leaderboard-hidden`, {
        method: "PUT",
        body: JSON.stringify({ reason, showReason }),
      });
      onDone();
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-2.5 rounded-2xl bg-danger-soft p-4">
      <TextArea
        label="Reason"
        hint="What you saw, in a sentence. Stored with the account."
        required
        maxLength={500}
        rows={2}
        value={reason}
        onChange={(e) => setReason(e.target.value)}
      />
      <Checkbox
        label={`Show the reason to ${username} on their profile`}
        checked={showReason}
        onChange={(e) => setShowReason(e.target.checked)}
      />
      <p className="m-0 text-[13px] text-muted">
        Hiding takes them off the public board. Their own stats keep updating, and the reason is in
        their data export either way.
      </p>
      {error && (
        <Notice tone="danger" role="alert">
          {error}
        </Notice>
      )}
      <div className="flex gap-2">
        <Button type="submit" variant="danger" busy={busy} disabled={reason.trim() === ""}>
          Hide {username}
        </Button>
        <Button type="button" variant="quiet" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
