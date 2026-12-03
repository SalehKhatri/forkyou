"use client";

import type { MeResponse, SettingsUpdate } from "@forkyou/shared";
import { useState } from "react";
import { api } from "@/lib/api.client";
import { Avatar, Card, Notice, OnlineDot, Switch } from "./ui";

/** What others see of you while you code. Each switch saves at once and undoes itself on error. */
export function PrivacySettings({ me }: { me: MeResponse }) {
  const [settings, setSettings] = useState({
    showPresence: me.showPresence,
    showLanguage: me.showLanguage,
  });
  const [error, setError] = useState<string | null>(null);

  async function update(patch: SettingsUpdate) {
    const previous = settings;
    setSettings({ ...settings, ...patch });
    setError(null);
    try {
      await api("/v1/me/settings", { method: "PATCH", body: JSON.stringify(patch) });
    } catch (err) {
      setSettings(previous);
      setError((err as Error).message);
    }
  }

  const { showPresence, showLanguage } = settings;
  const preview = showLanguage ? "the language you're coding in" : "that you're coding";

  return (
    <Card id="privacy" aria-labelledby="privacy-title" className="flex flex-col gap-1.5">
      <h2 id="privacy-title" className="font-display text-2xl font-extrabold tracking-[-0.02em]">
        Privacy
      </h2>
      <p className="mb-2.5 text-[15px] text-muted">
        Your time and rank are public on the board. Everything else here is up to you.
      </p>

      <div className="border-t border-border py-4">
        <Switch
          label="Show when I'm online"
          description="A green dot next to your name while you're coding."
          checked={showPresence}
          onCheckedChange={(v) => update({ showPresence: v })}
        />
      </div>
      <div className="border-t border-border py-4">
        <Switch
          label="Show what I'm coding in"
          description={`"TypeScript" next to your online dot. Needs the setting above.`}
          checked={showPresence && showLanguage}
          disabled={!showPresence}
          onCheckedChange={(v) => update({ showLanguage: v })}
        />
      </div>

      <div className="flex flex-wrap items-center gap-x-5 gap-y-3 rounded-2xl bg-bg px-4 py-4">
        <span className="text-[13px] font-semibold text-muted">
          On "Coding right now", others see
        </span>
        <span aria-live="polite">
          {showPresence ? (
            <span className="inline-flex min-h-10 items-center gap-2.5 rounded-xl border border-border bg-surface px-3.5 text-[15px]">
              <Avatar src={me.avatarUrl} name={me.username} size={26} />
              <span className="font-semibold">{me.username}</span>
              <OnlineDot />
              <span className="text-sm text-muted">{preview}</span>
            </span>
          ) : (
            <span className="text-[15px]">
              Nothing: you're left out of that list. You're still on the leaderboard.
            </span>
          )}
        </span>
      </div>

      <p className="mt-2.5 text-sm text-muted">
        Project names are set in your editor (
        <code className="font-mono text-[13px]">forkyou.sendProjectName</code>) and only ever shown
        to you. File names and code never leave it.
      </p>

      {error && (
        <Notice tone="danger" role="alert" className="mt-3">
          {error}
        </Notice>
      )}
    </Card>
  );
}
