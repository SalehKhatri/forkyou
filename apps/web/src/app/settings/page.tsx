import type { Metadata } from "next";
import { ApiKeys } from "@/components/api-keys";
import { DisplayNameField } from "@/components/display-name-field";
import { PrivacySettings } from "@/components/privacy-settings";
import { SectionNav } from "@/components/section-nav";
import { SignOutButton } from "@/components/sign-out-button";
import { Avatar, ButtonLink, Card, Notice } from "@/components/ui";
import { YourData } from "@/components/your-data";
import { getApiKeys, getLeaderboard, getMyBadges } from "@/lib/api.server";
import { formatMonthYear } from "@/lib/format";
import { requireMe } from "@/lib/require-me";

export const metadata: Metadata = { title: "Settings" };

const SECTIONS = [
  { id: "account", label: "Account" },
  { id: "editor", label: "Your editor" },
  { id: "privacy", label: "Privacy" },
  { id: "data", label: "Your data" },
];

export default async function SettingsPage() {
  const me = await requireMe("/settings");
  const [keys, board, badges] = await Promise.all([
    getApiKeys(),
    getLeaderboard("week").catch(() => ({ range: "week" as const, entries: [] })),
    getMyBadges().catch(() => null),
  ]);
  // Your real row for the privacy preview; hidden accounts aren't on the board.
  const entry = board.entries.find((e) => e.username === me.username) ?? null;
  // One clock for the whole render, so "used 4 minutes ago" matches when the page hydrates.
  const now = new Date().toISOString();

  return (
    <div className="flex flex-wrap items-start gap-x-10 gap-y-8">
      <SectionNav label="Settings sections" sections={SECTIONS} />

      <div className="flex min-w-0 flex-[999_1_560px] flex-col gap-6">
        <h1 className="font-display text-5xl leading-none font-extrabold tracking-[-0.04em]">
          Settings<span className="font-serif font-normal text-accent italic">.</span>
        </h1>

        {me.leaderboardHidden && (
          <Notice title="You're hidden from the leaderboard">
            Your activity looked unusual, so staff took you off the public board. Your own stats are
            unaffected and keep updating.
            {me.leaderboardHiddenReason && (
              <span className="mt-1.5 block">
                <strong>Reason:</strong> {me.leaderboardHiddenReason}
              </span>
            )}
          </Notice>
        )}

        <Card
          id="account"
          aria-labelledby="account-title"
          className="flex flex-wrap items-center gap-x-5 gap-y-4"
        >
          <Avatar src={me.avatarUrl} name={me.username} size={64} />
          <div className="flex min-w-0 flex-1 basis-56 flex-col gap-0.5">
            <h2
              id="account-title"
              className="font-display text-2xl font-extrabold tracking-[-0.02em]"
            >
              <bdi>{me.displayName ?? me.username}</bdi>
            </h2>
            <p className="text-[15px] text-muted">
              @{me.username} · signed in with GitHub · joined {formatMonthYear(me.createdAt)}
            </p>
          </div>
          <div className="flex flex-wrap gap-2.5">
            <ButtonLink href="/dashboard" size="sm">
              View profile
            </ButtonLink>
            <SignOutButton />
          </div>
          <div className="basis-full border-t border-border pt-4">
            <DisplayNameField initial={me.displayName} username={me.username} />
          </div>
          <p className="basis-full text-sm text-muted">
            Your picture comes from GitHub and updates each time you sign in.
          </p>
        </Card>

        <ApiKeys initial={keys} now={now} />
        <PrivacySettings me={me} entry={entry} badges={badges} />
        <YourData username={me.username} />
      </div>
    </div>
  );
}
