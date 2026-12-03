import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ApiKeys } from "@/components/api-keys";
import { PrivacySettings } from "@/components/privacy-settings";
import { SignOutButton } from "@/components/sign-out-button";
import { Avatar, ButtonLink, Card, Notice } from "@/components/ui";
import { YourData } from "@/components/your-data";
import { getApiKeys, getMe } from "@/lib/api.server";
import { formatMonthYear } from "@/lib/format";

export const metadata: Metadata = { title: "Settings" };

const SECTIONS = [
  { href: "#account", label: "Account" },
  { href: "#editor", label: "Your editor" },
  { href: "#privacy", label: "Privacy" },
  { href: "#data", label: "Your data" },
];

export default async function SettingsPage() {
  const me = await getMe();
  if (!me) redirect("/login");
  const keys = await getApiKeys();
  // One clock for the whole render, so "used 4 minutes ago" matches when the page hydrates.
  const now = new Date().toISOString();

  return (
    <div className="flex flex-wrap items-start gap-x-10 gap-y-8">
      <nav aria-label="Settings sections" className="flex max-w-56 flex-1 basis-48 flex-col gap-1">
        {SECTIONS.map((s) => (
          <a
            key={s.href}
            href={s.href}
            className="flex min-h-10 items-center rounded-[10px] px-3 text-[15px] font-medium text-muted hover:bg-surface-2 hover:text-fg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            {s.label}
          </a>
        ))}
      </nav>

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
              {me.name ?? me.username}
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
          <p className="basis-full border-t border-border pt-4 text-sm text-muted">
            Your name and picture come from GitHub and update each time you sign in.
          </p>
        </Card>

        <ApiKeys initial={keys} now={now} />
        <PrivacySettings me={me} />
        <YourData username={me.username} />
      </div>
    </div>
  );
}
