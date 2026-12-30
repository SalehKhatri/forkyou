import {
  HEARD_FROM_WINDOW_MS,
  type HeardFrom,
  SIGN_IN_HOME,
  signInReturnSchema,
} from "@forkyou/shared";

/** The welcome step's address, coming back to `next` afterwards when sign-in allows it. */
export function welcomePath(next?: string): string {
  return signInReturnSchema.safeParse(next).success
    ? `/welcome?next=${encodeURIComponent(next as string)}`
    : "/welcome";
}

/** Where `?next=` sends you after the welcome step: only the pages sign-in may return to. */
export function welcomeReturn(next: string | undefined): string {
  const back = signInReturnSchema.safeParse(next);
  return back.success ? back.data : SIGN_IN_HOME;
}

export type EditorPick = "vscode" | "other";

/**
 * After the welcome step: setting up your editor if it has no key yet and runs ForkYou, otherwise
 * where you were headed.
 */
export function afterWelcome(back: string, hasKey: boolean, editor: EditorPick | null): string {
  return !hasKey && editor !== "other" ? "/settings#editor" : back;
}

/** Only new accounts are asked, so existing ones seeing the step once aren't counted. */
export function asksHeardFrom(createdAt: string, now: Date): boolean {
  return now.getTime() - new Date(createdAt).getTime() < HEARD_FROM_WINDOW_MS;
}

export const HEARD_FROM_LABELS: Record<HeardFrom, string> = {
  friend: "A friend",
  github: "GitHub",
  x: "X",
  reddit: "Reddit",
  hacker_news: "Hacker News",
  youtube: "YouTube",
  newsletter: "A newsletter",
  other: "Somewhere else",
};
