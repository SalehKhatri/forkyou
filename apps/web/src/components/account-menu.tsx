"use client";

import * as Menu from "@radix-ui/react-dropdown-menu";
import Link from "next/link";
import { useSignOut } from "@/lib/use-sign-out";
import { useFriendNotifications } from "./friends/use-friend-notifications";
import { Avatar, InToastArea, Pill, Toast } from "./ui";

const item =
  "flex min-h-10 cursor-pointer items-center rounded-[10px] px-3 text-[15px] text-fg outline-none select-none data-[highlighted]:bg-surface-2";

/**
 * The signed-in user's menu, opened from their avatar. Radix handles focus, arrow keys and
 * Escape; the styling is ours. It's on every signed-in page, so it also carries live friend
 * notifications (ADR 0017): requests waiting for you as a count on the avatar and on Friends, and
 * a toast when someone asks you or accepts your request.
 */
export function AccountMenu({
  username,
  name,
  avatarUrl,
}: {
  username: string;
  name: string | null;
  avatarUrl: string | null;
}) {
  const signOut = useSignOut();
  const { incoming, toast, dismiss } = useFriendNotifications();
  const requests = `${incoming} friend request${incoming === 1 ? "" : "s"}`;
  return (
    <>
      <Menu.Root>
        <Menu.Trigger
          aria-label={incoming > 0 ? `Your account, ${requests}` : "Your account"}
          className="relative rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        >
          <Avatar src={avatarUrl} name={username} size={36} />
          {incoming > 0 && (
            <Pill
              tone="win"
              aria-hidden="true"
              className="absolute -top-1 -right-1.5 h-5! min-w-5 justify-center px-1.5! ring-2 ring-bg tabular-nums"
            >
              {incoming}
            </Pill>
          )}
        </Menu.Trigger>
        <Menu.Portal>
          <Menu.Content
            align="end"
            sideOffset={8}
            className="z-50 flex min-w-[210px] flex-col rounded-2xl border border-border bg-surface p-1.5 text-fg shadow-card"
          >
            <div className="mb-1 flex flex-col gap-0.5 border-b border-border px-3 pt-2 pb-2.5">
              <strong className="text-[15px]">{name ?? username}</strong>
              <span className="text-[13px] text-muted">@{username}</span>
            </div>
            <Menu.Item asChild className={item}>
              <Link href="/dashboard">Profile</Link>
            </Menu.Item>
            <Menu.Item asChild className={`${item} justify-between gap-3`}>
              <Link
                href="/dashboard?friends"
                aria-label={incoming > 0 ? `Friends, ${requests}` : "Friends"}
              >
                Friends
                {incoming > 0 && (
                  <Pill tone="win" className="h-5! min-w-5 justify-center px-1.5! tabular-nums">
                    {incoming}
                  </Pill>
                )}
              </Link>
            </Menu.Item>
            <Menu.Item asChild className={item}>
              <Link href="/settings">Settings</Link>
            </Menu.Item>
            <Menu.Separator className="my-1 h-px bg-border" />
            <Menu.Item className={`${item} text-danger-text`} onSelect={() => void signOut()}>
              Sign out
            </Menu.Item>
          </Menu.Content>
        </Menu.Portal>
      </Menu.Root>
      {toast && (
        <InToastArea>
          <Toast
            key={toast.key}
            onDismiss={dismiss}
            icon={<Avatar src={toast.avatarUrl} name={toast.username} size={28} />}
          >
            <strong className="font-semibold text-balance">{toast.text}</strong>
          </Toast>
        </InToastArea>
      )}
    </>
  );
}
