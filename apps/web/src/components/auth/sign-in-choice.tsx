"use client";

import { useEffect, useState } from "react";
import { type LastAccount, lastAccount } from "@/lib/last-account";
import { Avatar } from "../ui";
import { GitHubSignIn, signInHref } from "./github-sign-in";

/**
 * The account last signed in on this browser as one link, or else "Continue with GitHub". GitHub
 * picks the account it signs into, so it says who signed in here last, not who you'll be.
 */
export function SignInChoice({ next }: { next?: string }) {
  const [account, setAccount] = useState<LastAccount | null | undefined>(undefined);
  const [broken, setBroken] = useState(false);
  // Read after mount: it lives in this browser, so the server can't know it.
  useEffect(() => setAccount(lastAccount()), []);
  // The slot keeps the card's height, so the card can replace the button without a jump. Until
  // the browser is read, the button holds its place unseen, so it never flashes before the card.
  if (!account)
    return (
      <div className="flex min-h-17 w-full items-center justify-center">
        <GitHubSignIn next={next} className={account === undefined ? "invisible" : undefined} />
        {account === undefined && (
          <noscript>
            <GitHubSignIn next={next} />
          </noscript>
        )}
      </div>
    );
  return (
    <a
      href={signInHref(next)}
      className="flex min-h-17 w-full items-center gap-3 rounded-2xl border border-accent/40 bg-accent-soft px-3.5 py-3 text-left transition-[translate,border-color] duration-150 hover:-translate-y-0.5 hover:border-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent active:translate-y-0 motion-reduce:transition-none motion-reduce:hover:translate-y-0"
    >
      <Avatar
        src={broken ? null : account.avatarUrl}
        name={account.username}
        size={40}
        onError={() => setBroken(true)}
      />
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="text-[13px] text-muted">Last signed in</span>
        <strong className="truncate text-[15px] font-semibold" title={account.username}>
          {account.username}
        </strong>
        <span className="sr-only">, continue with GitHub</span>
      </span>
      <svg aria-hidden width="16" height="16" viewBox="0 0 24 24" className="shrink-0 text-accent">
        <path
          d="M9 6l6 6-6 6"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </a>
  );
}
