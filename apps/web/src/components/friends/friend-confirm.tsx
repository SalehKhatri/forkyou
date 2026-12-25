import type { ReactNode } from "react";

/** What blocking does, said the same on the Friends page and on a friend's profile. */
export function BlockConfirmText({
  username,
  from,
  onFriendsPage = false,
}: {
  username: string;
  from: "incoming" | "friends";
  onFriendsPage?: boolean;
}) {
  return (
    <>
      Block <strong>{username}</strong>?{" "}
      {from === "incoming" ? "We decline their request" : "You stop being friends"}, they can't ask
      you again, and they'll see you've blocked them.{" "}
      {onFriendsPage ? "Unblock any time under Blocked." : "Unblock any time on your Friends page."}
    </>
  );
}

export function RemoveConfirmText({ username }: { username: string }) {
  return (
    <>
      Remove <strong>{username}</strong> as a friend? They aren't told, and either of you can ask
      again.
    </>
  );
}

/** The tinted strip a confirm sits in, its text taking what the buttons leave. */
export function ConfirmStrip({ text, children }: { text: ReactNode; children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-1 rounded-2xl bg-danger-soft p-3">
      <span className="min-w-0 flex-1 basis-48 pr-1.5 text-sm">{text}</span>
      {/* Together, so the action and Keep wrap as a pair, never one alone. */}
      <span className="flex gap-1">{children}</span>
    </div>
  );
}
