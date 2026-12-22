// Server-side calls to the API. Profiles and friends follow ADR 0027.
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
 * Whether the visitor sends a session cookie, so pages can skip calls that would only answer 401.
 * Not proof of a valid session.
 */
export async function hasSessionCookie(): Promise<boolean> {
  const jar = await cookies();
  return jar.has("__Host-fy_session") || jar.has("fy_session");
}

async function apiFetch(path: string, init: RequestInit & { revalidate?: number } = {}) {
  const { revalidate, ...rest } = init;
  const cookieHeader = (await cookies()).toString();
  return fetch(`${API_URL}${path}`, {
    ...rest,
    headers: { ...(cookieHeader ? { cookie: cookieHeader } : {}), ...rest.headers },
    ...(revalidate === undefined ? { cache: "no-store" } : { next: { revalidate } }),
  });
}

export async function getMe(): Promise<MeResponse | null> {
  try {
    const res = await apiFetch("/v1/me");
    return res.ok ? ((await res.json()) as MeResponse) : null;
  } catch {
    return null;
  }
}

/**
 * Not kept in Next's cache: the API caches each board and clears it on writes, which a second copy
 * here would hide.
 */
export async function getLeaderboard(range: LeaderboardRange): Promise<LeaderboardResponse> {
  const res = await fetch(`${API_URL}/v1/leaderboard?range=${range}`, { cache: "no-store" });
  if (!res.ok) throw new Error(`leaderboard: ${res.status}`);
  return (await res.json()) as LeaderboardResponse;
}

/**
 * Sends cookies, as friends see switched-off profiles. Never in Next's cache, which keeps serving
 * its last copy after a 404, so a profile switched off would stay up.
 */
export async function getPublicProfile(username: string): Promise<PublicProfile | null> {
  const res = await apiFetch(`/v1/users/${encodeURIComponent(username)}`);
  if (res.status === 404 || res.status === 400) return null;
  if (!res.ok) throw new Error(`public profile: ${res.status}`);
  return (await res.json()) as PublicProfile;
}

/**
 * A switched-off profile's private page, or any profile's with `blockedYou` if its owner blocked
 * you. Null otherwise, so ask after `getPublicProfile` comes back empty. Not cached, as that one.
 */
export async function getPrivateProfile(username: string): Promise<PrivateProfile | null> {
  const res = await apiFetch(`/v1/users/${encodeURIComponent(username)}/private`);
  if (res.status === 404 || res.status === 400) return null;
  if (!res.ok) throw new Error(`private profile: ${res.status}`);
  return (await res.json()) as PrivateProfile;
}

/** Your friends, requests, blocks and link, or null if they didn't load. */
export async function getFriends(): Promise<FriendsResponse | null> {
  const res = await apiFetch("/v1/friends");
  return res.ok ? ((await res.json()) as FriendsResponse) : null;
}

/**
 * You and your friends ranked by the public board's rules, or null signed out or on error. Per
 * user, so never cached here.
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
 * Sends `tz`, so the API keeps your zone for badges. `{ streak: false }` leaves out the all-time
 * streak, which costs a scan of your whole history.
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

/** Null if they didn't load: pages that show them work without. */
export async function getMyBadges(): Promise<MeBadgesResponse | null> {
  const res = await apiFetch("/v1/me/badges");
  return res.ok ? ((await res.json()) as MeBadgesResponse) : null;
}

export async function getApiKeys(): Promise<ApiKey[]> {
  const res = await apiFetch("/v1/keys");
  return res.ok ? ((await res.json()) as ApiKey[]) : [];
}

/** The page checks the role first, so a failure here is a bug. */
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

export async function getStaffUser(username: string): Promise<StaffUser | null> {
  const res = await apiFetch(`/v1/staff/users/${encodeURIComponent(username)}?range=30d&tz=UTC`);
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`staff user: ${res.status}`);
  return (await res.json()) as StaffUser;
}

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

/** The staff ranked at or below you, most trusted first. */
export async function getStaffMembers(): Promise<StaffMember[]> {
  const res = await apiFetch("/v1/staff/members");
  if (!res.ok) throw new Error(`staff members: ${res.status}`);
  return (await res.json()) as StaffMember[];
}
