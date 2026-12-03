"use client";

import type { ApiKey, ApiKeyCreated } from "@forkyou/shared";
import { useState } from "react";
import { api } from "@/lib/api.client";
import { editorTips } from "@/lib/editor-tips";
import { formatAgo, formatDate } from "@/lib/format";
import { INSTALL_COMMAND } from "@/lib/install";
import { Ember } from "./ember";
import { Button, Card, Chip, Notice, Pill, TextField } from "./ui";

const STEPS = [
  {
    id: "install",
    body: (
      <>
        Install the extension
        <br />
        <code className="font-mono text-[12.5px] text-muted">{INSTALL_COMMAND}</code>
      </>
    ),
  },
  { id: "create", body: <>Create a key below and copy it. It's shown once.</> },
  {
    id: "paste",
    body: (
      <>
        In VS Code, run <strong>ForkYou: Configure API Key</strong> and paste it.
      </>
    ),
  },
];

/**
 * Connecting editors: the setup steps, your API keys (a new one is shown once), and revoking one
 * after an inline confirmation. `now` comes from the server so "used 4 minutes ago" renders the
 * same on both sides.
 */
export function ApiKeys({ initial, now }: { initial: ApiKey[]; now: string }) {
  const [keys, setKeys] = useState(initial);
  const [created, setCreated] = useState<ApiKeyCreated | null>(null);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [confirming, setConfirming] = useState<string | null>(null);
  const clock = new Date(now);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const key = await api<ApiKeyCreated>("/v1/keys", {
        method: "POST",
        body: JSON.stringify({ name: name.trim() || "My editor" }),
      });
      setCreated(key);
      setCopied(false);
      setKeys((k) => [...k, key]);
      setName("");
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function revoke(id: string) {
    setError(null);
    try {
      await api(`/v1/keys/${id}`, { method: "DELETE" });
      setKeys((k) => k.filter((key) => key.id !== id));
      if (created?.id === id) setCreated(null);
      setConfirming(null);
    } catch (err) {
      setError((err as Error).message);
    }
  }

  async function copy(text: string) {
    await navigator.clipboard.writeText(text);
    setCopied(true);
  }

  return (
    <Card id="editor" aria-labelledby="editor-title" className="flex flex-col gap-5">
      <div className="flex flex-wrap items-start justify-between gap-4 md:flex-nowrap">
        <div className="flex min-w-0 flex-col gap-1.5 md:max-w-md">
          <h2 id="editor-title" className="font-display text-2xl font-extrabold tracking-[-0.02em]">
            Your editor
          </h2>
          <p className="text-[15px] text-muted">
            Each editor signs in with its own API key, so you can revoke one laptop without touching
            the others.
          </p>
        </div>
        <Ember
          size={64}
          label="Ask Ember for a tip"
          lines={editorTips(keys, clock)}
          className="md:max-w-sm md:shrink-0"
        />
      </div>

      <ol className="m-0 grid list-none gap-2.5 p-0">
        {STEPS.map((step, i) => (
          <li
            key={step.id}
            className="flex gap-3 rounded-2xl bg-bg px-4 py-3.5 text-sm leading-normal"
          >
            <span className="grid size-7 shrink-0 place-items-center rounded-full bg-fg font-display text-sm font-bold text-bg">
              {i + 1}
            </span>
            <span>{step.body}</span>
          </li>
        ))}
      </ol>

      {created && (
        <div
          role="status"
          className="flex flex-col gap-3 rounded-2xl border border-win bg-win-soft p-4"
        >
          <p className="font-bold">Copy your key now. You won't see it again.</p>
          <div className="flex flex-wrap items-center gap-2.5">
            <code className="min-w-0 flex-1 rounded-xl border border-border bg-surface px-3.5 py-2.5 font-mono text-sm break-all">
              {created.key}
            </code>
            <Button variant="primary" size="sm" onClick={() => copy(created.key)}>
              {copied ? "Copied" : "Copy key"}
            </Button>
            <Button size="sm" onClick={() => setCreated(null)}>
              Done
            </Button>
          </div>
          <p className="text-[13px] text-win-text">
            ForkYou stores only a hash of it. Lost it? Revoke it and create a new one.
          </p>
        </div>
      )}

      <div>
        <h3 className="pb-2.5 font-bold">
          API keys <span className="font-medium text-muted">({keys.length})</span>
        </h3>
        <ul className="m-0 list-none p-0">
          {keys.map((k) => (
            <li
              key={k.id}
              className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-3 border-t border-border py-3.5"
            >
              <div className="flex min-w-0 flex-col gap-1">
                <span className="flex flex-wrap items-center gap-2 font-semibold">
                  {k.name} <Chip>{k.prefix}…</Chip>
                  {created?.id === k.id && <Pill tone="win">NEW</Pill>}
                </span>
                <span className="text-sm text-muted">
                  {k.lastUsedAt ? `Used ${formatAgo(k.lastUsedAt, clock)}` : "Not used yet"} ·
                  created {formatDate(k.createdAt)}
                </span>
              </div>
              {confirming === k.id ? (
                <div className="col-span-2 flex flex-wrap items-center gap-2.5 rounded-2xl bg-danger-soft px-3.5 py-3">
                  <span className="min-w-0 flex-1 text-sm">
                    Revoke <strong>{k.name}</strong>? The editor using it stops uploading until you
                    give it a new key.
                  </span>
                  <Button variant="danger" size="sm" onClick={() => revoke(k.id)}>
                    Revoke key
                  </Button>
                  <Button size="sm" onClick={() => setConfirming(null)}>
                    Cancel
                  </Button>
                </div>
              ) : (
                <Button
                  variant="danger-soft"
                  size="sm"
                  aria-label={`Revoke ${k.name}`}
                  onClick={() => setConfirming(k.id)}
                >
                  Revoke
                </Button>
              )}
            </li>
          ))}
        </ul>
        <form
          onSubmit={create}
          className="flex flex-wrap items-end gap-2.5 border-t border-border pt-4"
        >
          <div className="min-w-0 flex-1 basis-64">
            <TextField
              label="Name a new key"
              placeholder="e.g. Work laptop"
              maxLength={64}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>
          <Button type="submit" variant="primary" busy={busy}>
            Create key
          </Button>
        </form>
      </div>

      {error && (
        <Notice tone="danger" role="alert">
          {error}
        </Notice>
      )}
    </Card>
  );
}
