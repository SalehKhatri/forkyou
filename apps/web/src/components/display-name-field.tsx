"use client";

import { DISPLAY_NAME_MAX, displayNameSchema } from "@forkyou/shared";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { api } from "@/lib/api.client";
import { Button, TextField } from "./ui";

/** Your display name (ADR 0032), saved with its button; empty clears it. */
export function DisplayNameField({
  initial,
  username,
}: {
  initial: string | null;
  username: string;
}) {
  const router = useRouter();
  const [saved, setSaved] = useState(initial);
  const [value, setValue] = useState(initial ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const parsed = value.trim() === "" ? null : displayNameSchema.safeParse(value);
  const invalid = parsed && !parsed.success ? parsed.error.issues[0]?.message : undefined;
  const next = parsed?.success ? parsed.data : null;

  async function save() {
    setBusy(true);
    setError(null);
    setDone(false);
    try {
      await api("/v1/me/settings", {
        method: "PATCH",
        body: JSON.stringify({ displayName: next }),
      });
      setSaved(next);
      setValue(next ?? "");
      setDone(true);
      // The Account heading above shows the name, and it's drawn on the server.
      router.refresh();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form
      className="flex flex-col gap-2.5"
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
    >
      <TextField
        label="Display name"
        value={value}
        onChange={(e) => {
          setValue(e.target.value);
          setDone(false);
        }}
        maxLength={DISPLAY_NAME_MAX * 2}
        autoComplete="nickname"
        dir="auto"
        spellCheck={false}
        error={invalid ?? error ?? undefined}
        hint={`Everyone sees it beside @${username}. Up to ${DISPLAY_NAME_MAX} characters.`}
      />
      <div className="flex items-center gap-3">
        <Button
          type="submit"
          size="sm"
          busy={busy}
          disabled={invalid !== undefined || next === saved}
        >
          Save name
        </Button>
        <span role="status" className="text-sm text-muted">
          {done ? (saved ? "Saved." : "Cleared.") : ""}
        </span>
      </div>
    </form>
  );
}
