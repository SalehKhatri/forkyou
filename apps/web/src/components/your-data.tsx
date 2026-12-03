"use client";

import type { AccountDelete } from "@forkyou/shared";
import { useState } from "react";
import { api } from "@/lib/api.client";
import { Button, buttonClass, Card, Notice, TextField } from "./ui";

/** Download everything ForkYou stores about you, or delete your account after typing your name. */
export function YourData({ username }: { username: string }) {
  const [typed, setTyped] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function deleteAccount(e: React.FormEvent) {
    e.preventDefault();
    setDeleting(true);
    setError(null);
    try {
      const body: AccountDelete = { confirm: typed };
      await api("/v1/me", { method: "DELETE", body: JSON.stringify(body) });
      window.location.assign("/");
    } catch (err) {
      setError((err as Error).message);
      setDeleting(false);
    }
  }

  return (
    <Card id="data" aria-labelledby="data-title" className="flex flex-col gap-1.5">
      <h2 id="data-title" className="font-display text-2xl font-extrabold tracking-[-0.02em]">
        Your data
      </h2>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-3.5 py-4">
        <p className="min-w-0 flex-1 basis-80 text-[15px] text-muted">
          Download your profile, settings, API key names and every coding session as JSON.
        </p>
        {/* A plain link: the API sends the export as a file download. */}
        <a href="/api/v1/me/export" className={buttonClass()}>
          <svg aria-hidden width="18" height="18" viewBox="0 0 24 24">
            <path
              d="M12 4v11M7 10.5l5 5 5-5M5 20h14"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          Download my data
        </a>
      </div>

      <form
        onSubmit={deleteAccount}
        className="flex flex-col gap-3.5 rounded-2xl border border-danger-text/40 bg-danger-soft p-5"
      >
        <div className="flex flex-col gap-1">
          <h3 className="font-bold text-danger-text">Delete account</h3>
          <p className="text-[15px]">
            Deletes your account, your keys and all your coding time. This can't be undone.
          </p>
        </div>
        <div className="flex flex-wrap items-end gap-2.5">
          <div className="min-w-0 flex-1 basis-64">
            <TextField
              label={
                <>
                  Type <span className="font-mono">{username}</span> to confirm
                </>
              }
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              autoComplete="off"
              autoCapitalize="off"
              spellCheck={false}
            />
          </div>
          <Button type="submit" variant="danger" busy={deleting} disabled={typed !== username}>
            Delete my account
          </Button>
        </div>
        {error && (
          <Notice tone="danger" role="alert">
            {error}
          </Notice>
        )}
      </form>
    </Card>
  );
}
