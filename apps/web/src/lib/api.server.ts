import "server-only";
import type {
  ApiKey,
  AuditPage,
  FriendLinkOwner,
  FriendStatus,
  FriendsBoardResponse,
  FriendsResponse,
  HiddenAccount,
  LeaderboardRange,
  LeaderboardResponse,
  MeBadgesResponse,
  MeResponse,
  OnlineUser,
  PrivateProfile,
  PublicProfile,
  ReviewQueueEntry,
  StaffMember,
  StaffOverview,
  StaffUser,
  StaffUserListItem,
  StatsRange,
  StatsResponse,
  StatsWithoutStreak,
} from "@forkyou/shared";
import { cookies } from "next/headers";

const API_URL = process.env.API_URL ?? "http://localhost:4000";

/**
 * Whether the visitor sends a session cookie (`__Host-fy_session` in production, `fy_session` in
 * development), so pages can skip calls that would only answer 401. Not proof of a valid session.
 */
export async function hasSessionCookie(): Promise<boolean> {
  const jar = await cookies();
  return jar.has("__Host-fy_session") || jar.has("fy_session");
}

/** Server-side fetch to the API, forwarding the visitor's cookies. */
async function apiFetch(path: string, init: RequestInit & { revalidate?: number } = {}) {
  const { revalidate, ...rest } = init;
  const cookieHeader = (await cookies()).toString();
  return fetch(`${API_URL}${path}`, {
    ...rest,
    headers: { ...(cookieHeader ? { cookie: cookieHeader } : {}), ...rest.headers },
    ...(revalidate === undefined ? { cache: "no-store" } : { next: { revalidate } }),
  });
}

/** The signed-in user, or null. Never throws for a signed-out visitor. */
export async function getMe(): Promise<MeResponse | null> {
  try {
    const res = await apiFetch("/v1/me");
    return res.ok ? ((await res.json()) as MeResponse) : null;
  } catch {
    return null;
  }
}

/**
 * A public board. Not kept in Next's cache: the API already caches each board for 30 s and clears
 * it when a row is saved or staff hide or show someone, which a second copy here would hide.
 */
export async function getLeaderboard(range: LeaderboardRange): Promise<LeaderboardResponse> {
  const res = await fetch(`${API_URL}/v1/leaderboard?range=${range}`, { cache: "no-store" });
  if (!res.ok) throw new Error(`leaderboard: ${res.status}`);
  return (await res.json()) as LeaderboardResponse;
}

/**
 * Someone's public profile (ADR 0027), or null when there's none to show: no such account, the
 * profile is switched off, staff hid them (all one 404), or a name too long to be a username (400).
 * Sends the visitor's cookies, because a friend sees a switched-off profile (ADR 0027); the API
 * answers that view `private, no-store`, and everyone else the public one. Never kept in Next's
 * cache: when a revalidation answers 404 it goes on serving its last good copy, and a profile
 * switched off would stay up. The API caches the public one for 30 s already.
 */
export async function getPublicProfile(username: string): Promise<PublicProfile | null> {
  const res = await apiFetch(`/v1/users/${encodeURIComponent(username)}`);
  if (res.status === 404 || res.status === 400) return null;
  if (!res.ok) throw new Error(`public profile: ${res.status}`);
  return (await res.json()) as PublicProfile;
}

/**
 * The private page of a switched-off profile (ADR 0027): username and avatar. For someone the
 * owner blocked, the same page for any profile, with `blockedYou`. Null for anything else (no such
 * account, a public profile, one hidden by staff: one 404), so ask after `getPublicProfile` comes
 * back empty. Not kept in Next's cache, for the same reason as that.
 */
export async function getPrivateProfile(username: string): Promise<PrivateProfile | null> {
  const res = await apiFetch(`/v1/users/${encodeURIComponent(username)}/private`);
  if (res.status === 404 || res.status === 400) return null;
  if (!res.ok) throw new Error(`private profile: ${res.status}`);
  return (await res.json()) as PrivateProfile;
}

/** Your friends, requests, blocks and link (ADR 0027), or null if they didn't load. */
export async function getFriends(): Promise<FriendsResponse | null> {
  const res = await apiFetch("/v1/friends");
  return res.ok ? ((await res.json()) as FriendsResponse) : null;
}

/**
 * You and your friends ranked by the public board's rules (ADR 0027), or null signed out or on
 * error. Per user, so never cached here; the API answers it `private, no-store`.
 */
export async function getFriendsBoard(
  range: LeaderboardRange,
): Promise<FriendsBoardResponse | null> {
  try {
    const res = await apiFetch(`/v1/leaderboard/friends?range=${range}`);
    return res.ok ? ((await res.json()) as FriendsBoardResponse) : null;
  } catch {
    return null;
  }
}

/** How you're connected to `username`, for their profile's button; null signed out or on error. */
export async function getFriendStatus(username: string): Promise<FriendStatus["status"] | null> {
  const res = await apiFetch(`/v1/friends/status/${encodeURIComponent(username)}`);
  return res.ok ? ((await res.json()) as FriendStatus).status : null;
}

/**
 * Whose friend link this is, for the page it opens (`blocked_you` if its owner blocked you), or
 * null for an unknown or replaced link. The token goes in the body, not the URL.
 */
export async function resolveFriendLink(token: string): Promise<FriendLinkOwner | null> {
  const res = await apiFetch("/v1/friends/links/resolve", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ token }),
  });
  if (res.status === 404 || res.status === 400) return null;
  if (!res.ok) throw new Error(`friend link: ${res.status}`);
  return (await res.json()) as FriendLinkOwner;
}

export async function getOnline(): Promise<{ count: number; users: OnlineUser[] }> {
  try {
    const res = await fetch(`${API_URL}/v1/presence/online`, { next: { revalidate: 15 } });
    if (!res.ok) return { count: 0, users: [] };
    return (await res.json()) as { count: number; users: OnlineUser[] };
  } catch {
    return { count: 0, users: [] };
  }
}

/**
 * Your own stats for a range, in your time zone, or null if they didn't load. Like the profile,
 * it sends `tz`, so the API keeps your zone for badges. `{ streak: false }` leaves out the
 * all-time streak, which costs a scan of your whole history, when the caller doesn't need it.
 */
export async function getMyStats(range: StatsRange, tz: string): Promise<StatsResponse | null>;
export async function getMyStats(
  range: StatsRange,
  tz: string,
  options: { streak: false },
): Promise<StatsWithoutStreak | null>;
export async function getMyStats(
  range: StatsRange,
  tz: string,
  options?: { streak: false },
): Promise<StatsResponse | StatsWithoutStreak | null> {
  const skip = options?.streak === false ? "&streak=false" : "";
  const res = await apiFetch(`/v1/me/stats?range=${range}&tz=${encodeURIComponent(tz)}${skip}`);
  return res.ok ? ((await res.json()) as StatsResponse | StatsWithoutStreak) : null;
}

/** Your badges (ADR 0026), or null if they didn't load: pages that show them work without. */
export async function getMyBadges(): Promise<MeBadgesResponse | null> {
  const res = await apiFetch("/v1/me/badges");
  return res.ok ? ((await res.json()) as MeBadgesResponse) : null;
}

export async function getApiKeys(): Promise<ApiKey[]> {
  const res = await apiFetch("/v1/keys");
  return res.ok ? ((await res.json()) as ApiKey[]) : [];
}

/** The staff overview (ADR 0024). The page checks the role first, so a failure here is a bug. */
export async function getStaffOverview(): Promise<StaffOverview> {
  const res = await apiFetch("/v1/staff/overview");
  if (!res.ok) throw new Error(`staff overview: ${res.status}`);
  return (await res.json()) as StaffOverview;
}

/** Flagged accounts, most time this week first. Cached for a minute by the API. */
export async function getReviewQueue(): Promise<ReviewQueueEntry[]> {
  const res = await apiFetch("/v1/staff/review-queue");
  if (!res.ok) throw new Error(`review queue: ${res.status}`);
  return (await res.json()) as ReviewQueueEntry[];
}

/** One account for review, with 30 days of stats in UTC; null when there's no such account. */
export async function getStaffUser(username: string): Promise<StaffUser | null> {
  const res = await apiFetch(`/v1/staff/users/${encodeURIComponent(username)}?range=30d&tz=UTC`);
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`staff user: ${res.status}`);
  return (await res.json()) as StaffUser;
}

/** The most recently seen accounts, for the staff Accounts tab before anything is typed. */
export async function getRecentStaffUsers(): Promise<StaffUserListItem[]> {
  const res = await apiFetch("/v1/staff/users");
  if (!res.ok) throw new Error(`staff users: ${res.status}`);
  return (await res.json()) as StaffUserListItem[];
}

/** Accounts hidden from the board, oldest first. */
export async function getHiddenAccounts(): Promise<HiddenAccount[]> {
  const res = await apiFetch("/v1/staff/leaderboard-hidden");
  if (!res.ok) throw new Error(`hidden accounts: ${res.status}`);
  return (await res.json()) as HiddenAccount[];
}

/** The newest page of the audit log (admins and up). */
export async function getAuditPage(): Promise<AuditPage> {
  const res = await apiFetch("/v1/staff/audit?limit=50");
  if (!res.ok) throw new Error(`audit log: ${res.status}`);
  return (await res.json()) as AuditPage;
}

/** The staff ranked at or below you, most trusted first (ADR 0024). */
export async function getStaffMembers(): Promise<StaffMember[]> {
  const res = await apiFetch("/v1/staff/members");
  if (!res.ok) throw new Error(`staff members: ${res.status}`);
  return (await res.json()) as StaffMember[];
}
