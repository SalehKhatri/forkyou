const KEY = "fy-last-account";

/** GitHub's username rules, so a value edited in storage can't show anything else. */
const USERNAME = /^[A-Za-z0-9-]{1,39}$/;

export type LastAccount = { username: string; avatarUrl: string | null };

/** Kept in this browser only, never sent to ForkYou: the sign-in page names it as a hint. */
export function rememberAccount(account: LastAccount): void {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(account));
  } catch {
    // Storage can be off (private windows); the sign-in page then shows no hint.
  }
}

/** Deleting your account removes it too: nothing about you stays behind. */
export function forgetAccount(): void {
  try {
    window.localStorage.removeItem(KEY);
  } catch {
    // Storage off: there was nothing to forget.
  }
}

export function lastAccount(): LastAccount | null {
  try {
    const raw = window.localStorage.getItem(KEY);
    const parsed = (raw ? JSON.parse(raw) : null) as Partial<LastAccount> | null;
    if (typeof parsed?.username !== "string" || !USERNAME.test(parsed.username)) return null;
    const avatar = parsed.avatarUrl;
    return {
      username: parsed.username,
      avatarUrl: typeof avatar === "string" && avatar.startsWith("https:") ? avatar : null,
    };
  } catch {
    return null;
  }
}
