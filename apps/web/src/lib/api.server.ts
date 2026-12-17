import "server-only";
import type {
  ApiKey,
  AuditPage,
  HiddenAccount,
  LeaderboardRange,
  LeaderboardResponse,
  MeBadgesResponse,
  MeResponse,
  OnlineUser,
  PublicProfile,
  ReviewQueueEntry,
  StaffMember,
  StaffOverview,
  StaffUser,
  StaffUserListItem,
  StatsRange,
  StatsResponse,
} from "@forkyou/shared";
import { cookies } from "next/headers";

const API_URL = process.env.API_URL ?? "http://localhost:4000";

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

export async function getLeaderboard(range: LeaderboardRange): Promise<LeaderboardResponse> {
  const res = await fetch(`${API_URL}/v1/leaderboard?range=${range}`, { next: { revalidate: 30 } });
  if (!res.ok) throw new Error(`leaderboard: ${res.status}`);
  return (await res.json()) as LeaderboardResponse;
}

/**
 * Someone's public profile (ADR 0012), or null when there's none to show: no such account, the
 * profile is switched off, staff hid them (all one 404), or a name too long to be a username (400).
 * Public, so no cookies are sent. Never kept in Next's cache: when a revalidation answers 404 it
 * goes on serving its last good copy, and a profile switched off would stay up. The API caches it
 * for 30 s already.
 */
export async function getPublicProfile(username: string): Promise<PublicProfile | null> {
  const res = await fetch(`${API_URL}/v1/users/${encodeURIComponent(username)}`, {
    cache: "no-store",
  });
  if (res.status === 404 || res.status === 400) return null;
  if (!res.ok) throw new Error(`public profile: ${res.status}`);
  return (await res.json()) as PublicProfile;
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
 * it sends `tz`, so the API keeps your zone for badges.
 */
export async function getMyStats(range: StatsRange, tz: string): Promise<StatsResponse | null> {
  const res = await apiFetch(`/v1/me/stats?range=${range}&tz=${encodeURIComponent(tz)}`);
  return res.ok ? ((await res.json()) as StatsResponse) : null;
}

/** Your badges (ADR 0014), or null if they didn't load: pages that show them work without. */
export async function getMyBadges(): Promise<MeBadgesResponse | null> {
  const res = await apiFetch("/v1/me/badges");
  return res.ok ? ((await res.json()) as MeBadgesResponse) : null;
}

export async function getApiKeys(): Promise<ApiKey[]> {
  const res = await apiFetch("/v1/keys");
  return res.ok ? ((await res.json()) as ApiKey[]) : [];
}

/** The staff overview (ADR 0009). The page checks the role first, so a failure here is a bug. */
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

/** The staff ranked at or below you, most trusted first (ADR 0013). */
export async function getStaffMembers(): Promise<StaffMember[]> {
  const res = await apiFetch("/v1/staff/members");
  if (!res.ok) throw new Error(`staff members: ${res.status}`);
  return (await res.json()) as StaffMember[];
}
