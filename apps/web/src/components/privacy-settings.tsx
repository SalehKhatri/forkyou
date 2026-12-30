"use client";

/*
 * Profile visibility (ADR 0030): on, everyone sees it; off, friends still do and everyone else
 * gets its private page (just name and avatar), so the address works either way. Staff hiding an
 * account makes its profile and private page a 404 for everyone, friends too.
 */

import {
  type LeaderboardEntry,
  type MeBadgesResponse,
  type MeResponse,
  publicRow,
  type SettingsUpdate,
} from "@forkyou/shared";
import Link from "next/link";
import { useState, useSyncExternalStore } from "react";
import { api } from "@/lib/api.client";
import { earnedTiers } from "@/lib/row-editor";
import { CodingNowRow } from "./board/coding-now";
import { RowPreview } from "./board/row-preview";
import { Card, Notice, Pill, Switch } from "./ui";

/** What each switch says, here and on the welcome step, so both promise the same thing. */
export const PRIVACY_COPY = {
  showPresence: {
    label: "Show when I'm online",
    description: "A green dot next to your name while you're coding.",
  },
  showLanguage: {
    label: "Show what I'm coding in",
    description: "Your language next to your name in “Coding right now”. Needs the setting above.",
  },
  showMomentBadges: {
    label: "Show my moment badges",
    description:
      "Night owl, Early bird, Weekend warrior and Marathon say when and how long you code. Off, only you see them.",
  },
  profilePublic: {
    label: "Public profile",
    description: "A page with your boards, streak and badges, linked from your row on the board.",
  },
} as const;

/**
 * Each switch saves at once and undoes itself on error. `entry` (your row on this week's board)
 * gives the preview your real rank and time; null when you're not on it, and it shows neither.
 */
export function PrivacySettings({
  me,
  entry,
  badges = null,
}: {
  me: MeResponse;
  entry: LeaderboardEntry | null;
  /** Your badges, so the preview can show what "Show my moment badges" changes; null if unknown. */
  badges?: MeBadgesResponse | null;
}) {
  const [settings, setSettings] = useState({
    showPresence: me.showPresence,
    showLanguage: me.showLanguage,
    showMomentBadges: me.showMomentBadges,
    profilePublic: me.profilePublic,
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

  const { showPresence, showLanguage, showMomentBadges, profilePublic } = settings;
  const profilePath = `/u/${encodeURIComponent(me.username)}`;
  // The address to share, on whichever site this is (forkyou.dev, a preview, localhost). The
  // server doesn't know it, so the first render shows the path alone.
  const host = useSyncExternalStore(noSubscribe, browserHost, noHost);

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
          {...PRIVACY_COPY.showPresence}
          checked={showPresence}
          onCheckedChange={(v) => update({ showPresence: v })}
        />
      </div>
      <div className="border-t border-border py-4">
        <Switch
          {...PRIVACY_COPY.showLanguage}
          checked={showPresence && showLanguage}
          disabled={!showPresence}
          onCheckedChange={(v) => update({ showLanguage: v })}
        />
      </div>

      <div className="border-t border-border py-4">
        <Switch
          {...PRIVACY_COPY.showMomentBadges}
          checked={showMomentBadges}
          onCheckedChange={(v) => update({ showMomentBadges: v })}
        />
      </div>

      <div className="border-t border-border py-4">
        <Switch
          {...PRIVACY_COPY.profilePublic}
          checked={profilePublic}
          onCheckedChange={(v) => update({ profilePublic: v })}
        />
      </div>

      {/* The board shows your top language either way; the language switch is only about the
          language next to your name while you code. */}
      <div className="flex flex-col gap-2.5 rounded-2xl bg-bg px-3 py-3.5 sm:px-4">
        <span className="text-xs font-semibold tracking-[0.04em] text-muted uppercase">
          Preview
        </span>
        <span className="text-[13px] text-muted">On the board</span>
        <RowPreview
          entry={{
            rank: entry?.rank ?? null,
            username: me.username,
            displayName: me.displayName,
            avatarUrl: me.avatarUrl,
            totalSeconds: entry?.totalSeconds ?? null,
            // Off this week's board there's no top language yet; show the one your editor last
            // reported, so the preview looks like your row will.
            topLanguage: entry?.topLanguage ?? me.presenceLanguage,
            online: showPresence,
            // Your saved row as others will see it with these switches: the moment parts come
            // and go with "Show my moment badges". Without your badges, the board's copy.
            ...(badges
              ? publicRow(
                  {
                    rowStyle: me.row.style,
                    title: me.row.title,
                    pinnedBadges: me.row.pinnedBadges,
                  },
                  showMomentBadges,
                  earnedTiers(badges),
                )
              : { style: entry?.style, title: entry?.title, badges: entry?.badges }),
          }}
        />
        <span className="text-[13px] text-muted">Your profile</span>
        <span className="flex min-w-0 items-center gap-2.5 rounded-xl border border-border bg-surface px-3 py-2 font-mono text-[13px]">
          {me.leaderboardHidden ? (
            // Settings already says the account is hidden, so the 404 tells them nothing new.
            <>
              <span className="flex min-w-0 text-muted line-through">
                <span className="truncate">{host}</span>
                <span className="shrink-0">{profilePath}</span>
              </span>
              <Pill className="ml-auto shrink-0">404 not found</Pill>
            </>
          ) : (
            <>
              {/* On a narrow screen the host gives way, never the name. */}
              <Link
                href={profilePath}
                className="tap flex min-w-0 font-semibold text-accent underline-offset-2 hover:underline"
              >
                <span className="truncate">{host}</span>
                <span className="shrink-0">{profilePath}</span>
              </Link>
              {profilePublic ? (
                <Pill tone="accent" className="ml-auto shrink-0">
                  Public
                </Pill>
              ) : (
                <Pill className="ml-auto shrink-0">Private</Pill>
              )}
            </>
          )}
        </span>
        {showPresence && (
          <>
            <span className="text-[13px] text-muted">In “Coding right now”</span>
            <span className="rounded-xl border border-border bg-surface px-3 py-2">
              <CodingNowRow
                username={me.username}
                avatarUrl={me.avatarUrl}
                // What your editor last reported, as "Coding right now" shows it; your top
                // language this week if it hasn't reported one.
                language={showLanguage ? (me.presenceLanguage ?? entry?.topLanguage ?? null) : null}
              />
            </span>
          </>
        )}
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

const noSubscribe = () => () => {};
const browserHost = () => window.location.host;
const noHost = () => "";
