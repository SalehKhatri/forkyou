// @vitest-environment jsdom
import type { MeResponse } from "@forkyou/shared";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const { getMe } = vi.hoisted(() => ({ getMe: vi.fn() }));
vi.mock("@/lib/api.server", () => ({ getMe }));
vi.mock("next/navigation", () => ({
  usePathname: () => "/",
  useRouter: () => ({ refresh: vi.fn() }),
}));
// Live friend notifications have their own tests; here they'd need a server to stream from.
vi.mock("./friends/use-friend-notifications", () => ({
  useFriendNotifications: () => ({ incoming: 0, toast: null, dismiss: () => {} }),
}));

const { SiteHeader } = await import("./site-header");

afterEach(cleanup);

const ME: MeResponse = {
  id: "00000000-0000-4000-8000-000000000001",
  username: "ada",
  name: null,
  displayName: null,
  welcomed: true,
  avatarUrl: null,
  showPresence: true,
  showLanguage: true,
  leaderboardHidden: false,
  leaderboardHiddenReason: null,
  staffRole: null,
  showMomentBadges: false,
  profilePublic: true,
  presenceLanguage: null,
  timeZone: null,
  row: { style: "plain", title: null, pinnedBadges: [] },
  createdAt: "2026-03-01T00:00:00.000Z",
};

async function renderHeader() {
  render(await SiteHeader({ theme: "light" }));
}

describe("SiteHeader", () => {
  it("shows staff the Staff link", async () => {
    getMe.mockResolvedValue({ ...ME, staffRole: "moderator" });
    await renderHeader();

    expect(screen.getByRole("link", { name: "Staff" }).getAttribute("href")).toBe("/admin");
  });

  it("never shows the Staff link to anyone else", async () => {
    getMe.mockResolvedValue(ME);
    await renderHeader();

    expect(screen.getByRole("link", { name: "Profile" })).toBeDefined();
    expect(screen.queryByRole("link", { name: "Staff" })).toBeNull();
  });

  it("shows neither Profile nor Staff when signed out", async () => {
    getMe.mockResolvedValue(null);
    await renderHeader();

    expect(screen.getByRole("link", { name: "Leaderboard" })).toBeDefined();
    expect(screen.queryByRole("link", { name: "Profile" })).toBeNull();
    expect(screen.queryByRole("link", { name: "Staff" })).toBeNull();
  });
});
