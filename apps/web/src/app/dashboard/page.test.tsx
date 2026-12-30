// @vitest-environment jsdom
import type { MeResponse, StatsResponse } from "@forkyou/shared";
import { cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const server = vi.hoisted(() => ({
  getMe: vi.fn(),
  getApiKeys: vi.fn(),
  getFriends: vi.fn(),
  getLeaderboard: vi.fn(),
  getMyStats: vi.fn(),
}));
vi.mock("@/lib/api.server", () => server);
vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw new Error(`NEXT_REDIRECT ${to}`);
  },
}));
// The page is what's under test: the profile only shows what it was given.
const profile = vi.hoisted(() => ({ firstWeek: undefined as unknown }));
vi.mock("@/components/profile/profile", () => ({
  Profile: (props: { firstWeek: unknown }) => {
    profile.firstWeek = props.firstWeek;
    return null;
  },
}));

const { default: ProfilePage } = await import("./page");

const ME = {
  username: "ada",
  leaderboardHidden: false,
  leaderboardHiddenReason: null,
  timeZone: "Europe/Berlin",
} as MeResponse;
const WEEK = { range: "7d", totalSeconds: 3600 } as StatsResponse;

beforeEach(() => {
  profile.firstWeek = undefined;
  server.getMe.mockReset().mockResolvedValue(ME);
  server.getApiKeys.mockReset().mockResolvedValue([{ id: "k" }]);
  server.getFriends.mockReset().mockResolvedValue(null);
  server.getLeaderboard.mockReset().mockResolvedValue({ range: "week", entries: [] });
  server.getMyStats.mockReset().mockResolvedValue(WEEK);
});
afterEach(cleanup);

describe("/dashboard", () => {
  it("sends an account that hasn't done the welcome step there first, and back here after", async () => {
    server.getMe.mockResolvedValue({ ...ME, welcomed: false });

    await expect(ProfilePage({ searchParams: Promise.resolve({}) })).rejects.toThrow(
      "NEXT_REDIRECT /welcome?next=%2Fdashboard",
    );
  });

  it("draws your first week on the server, in the zone saved for your badges", async () => {
    render(await ProfilePage({ searchParams: Promise.resolve({}) }));

    expect(server.getMyStats).toHaveBeenCalledWith("7d", "Europe/Berlin");
    expect(profile.firstWeek).toEqual({ timeZone: "Europe/Berlin", stats: WEEK });
  });

  it("leaves the week to the browser when no zone is saved yet", async () => {
    server.getMe.mockResolvedValue({ ...ME, timeZone: null });

    render(await ProfilePage({ searchParams: Promise.resolve({}) }));

    expect(server.getMyStats).not.toHaveBeenCalled();
    expect(profile.firstWeek).toBeNull();
  });

  it("leaves the week to the browser when the stats don't load", async () => {
    server.getMyStats.mockResolvedValueOnce(null);
    render(await ProfilePage({ searchParams: Promise.resolve({}) }));
    expect(profile.firstWeek).toBeNull();

    server.getMyStats.mockRejectedValueOnce(new Error("API down"));
    render(await ProfilePage({ searchParams: Promise.resolve({}) }));
    expect(profile.firstWeek).toBeNull();
  });

  it("sends an old ?friends link to the Friends page", async () => {
    await expect(ProfilePage({ searchParams: Promise.resolve({ friends: "" }) })).rejects.toThrow(
      "NEXT_REDIRECT /friends",
    );
  });

  it("sends a signed-out visitor to sign in, and back here afterwards", async () => {
    server.getMe.mockResolvedValue(null);

    await expect(ProfilePage({ searchParams: Promise.resolve({}) })).rejects.toThrow(
      "NEXT_REDIRECT /login?next=/dashboard",
    );
  });
});
