"use client";

import { type FormEvent, useState } from "react";
import { api } from "@/lib/api.client";
import { Button, Notice, TextArea } from "../ui";

/**
 * Clearing someone's display name (ADR 0032), with a reason for the audit log. They can set
 * another; hiding the account is the answer to repeats. The API refuses unless you outrank them.
 */
export function NameResetForm({
  username,
  onDone,
  onCancel,
}: {
  username: string;
  onDone: () => void;
  onCancel: () => void;
}) {
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api(`/v1/staff/users/${encodeURIComponent(username)}/display-name`, {
        method: "DELETE",
        body: JSON.stringify({ reason }),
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
        hint="Why it has to go, in a sentence. Kept in the audit log, without the name."
        required
        maxLength={500}
        rows={2}
        value={reason}
        onChange={(e) => setReason(e.target.value)}
      />
      <p className="m-0 text-[13px] text-muted">
        Their rows and profile show only {username} again. They can set another name.
      </p>
      {error && (
        <Notice tone="danger" role="alert">
          {error}
        </Notice>
      )}
      <div className="flex gap-2">
        <Button type="submit" variant="danger" busy={busy} disabled={reason.trim() === ""}>
          Clear display name
        </Button>
        <Button type="button" variant="quiet" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
