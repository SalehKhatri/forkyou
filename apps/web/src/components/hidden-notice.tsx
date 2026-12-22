import { Notice } from "./ui";

/**
 * Shown to someone staff hid from the leaderboard (ADR 0024), with the reason if staff chose to
 * show it.
 */
export function HiddenNotice({ reason }: { reason: string | null }) {
  return (
    <Notice title="You're hidden from the leaderboard.">
      Your activity looked unusual, so your account isn't shown on the public leaderboard. Your
      stats are unaffected and keep updating. If you think this is a mistake, email{" "}
      <a className="underline underline-offset-2" href="mailto:saleh@forkyou.dev">
        saleh@forkyou.dev
      </a>
      .
      {reason && (
        <span className="mt-1 block">
          <strong className="font-semibold">Reason:</strong> {reason}
        </span>
      )}
    </Notice>
  );
}
