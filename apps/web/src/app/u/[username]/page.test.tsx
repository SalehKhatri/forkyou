// @vitest-environment jsdom
import type { MeResponse, PublicProfile } from "@forkyou/shared";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const server = vi.hoisted(() => ({
  getPublicProfile: vi.fn(),
  getPrivateProfile: vi.fn(),
  getMe: vi.fn(),
  getFriendStatus: vi.fn(),
}));
vi.mock("@/lib/api.server", () => server);
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
  useRouter: () => ({ refresh: vi.fn() }),
}));

const { default: PublicProfilePage, generateMetadata } = await import("./page");

const ADA: PublicProfile = {
  username: "ada",
  avatarUrl: null,
  boards: [],
  week: { totalSeconds: 0, topLanguage: null },
  codingNow: null,
  streak: 0,
  badges: [],
  row: { style: "plain", title: null, badges: [] },
};

const params = (username: string) => ({ params: Promise.resolve({ username }) });

beforeEach(() => {
  window.matchMedia = vi
    .fn()
    .mockReturnValue({ matches: true }) as unknown as typeof window.matchMedia;
});
afterEach(() => {
  cleanup();
  server.getPublicProfile.mockReset();
  server.getPrivateProfile.mockReset();
  server.getMe.mockReset();
  server.getFriendStatus.mockReset();
});

describe("/u/[username]", () => {
  it("asks search engines not to index a profile, or the 404 in its place", async () => {
    server.getPublicProfile.mockResolvedValueOnce(ADA);
    expect(await generateMetadata(params("ada"))).toEqual({
      title: "ada",
      robots: { index: false },
    });

    server.getPublicProfile.mockResolvedValueOnce(null);
    expect(await generateMetadata(params("nobody"))).toEqual({
      title: "Not found",
      robots: { index: false },
    });
  });

  it("is the site's 404 when there's no profile and no private page to show", async () => {
    server.getPublicProfile.mockResolvedValueOnce(null);
    server.getPrivateProfile.mockResolvedValueOnce(null);
    server.getMe.mockResolvedValueOnce(null);

    await expect(PublicProfilePage(params("nobody"))).rejects.toThrow("NEXT_NOT_FOUND");
    expect(server.getPublicProfile).toHaveBeenCalledWith("nobody");
    expect(server.getPrivateProfile).toHaveBeenCalledWith("nobody");
  });

  it("titles a switched-off profile's private page with their name", async () => {
    server.getPublicProfile.mockResolvedValueOnce(null);
    server.getPrivateProfile.mockResolvedValueOnce({ username: "ada", avatarUrl: null });

    expect(await generateMetadata(params("ada"))).toEqual({
      title: "ada",
      robots: { index: false },
    });
  });

  it("shows a switched-off profile's private page: who they are, that it's private, Add friend", async () => {
    server.getPublicProfile.mockResolvedValueOnce(null);
    server.getPrivateProfile.mockResolvedValueOnce({ username: "ada", avatarUrl: null });
    server.getMe.mockResolvedValueOnce(null);
    server.getFriendStatus.mockResolvedValueOnce(null); // the API's 401, signed out

    render(await PublicProfilePage(params("ada")));

    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("ada");
    expect(screen.getByText("Private profile")).toBeDefined();
    expect(screen.getByRole("link", { name: "Add friend" }).getAttribute("href")).toBe(
      "/api/auth/github?next=%2Fu%2Fada",
    );
    expect(screen.queryByText("This is your private profile")).toBeNull();
  });

  it("shows someone the owner blocked only the card saying so (ADR 0030)", async () => {
    server.getPublicProfile.mockResolvedValueOnce(null);
    server.getPrivateProfile.mockResolvedValueOnce({
      username: "ada",
      avatarUrl: null,
      blockedYou: true,
    });
    server.getMe.mockResolvedValueOnce({ username: "linus" } as MeResponse);
    server.getFriendStatus.mockResolvedValueOnce("blocked_you");

    render(await PublicProfilePage(params("ada")));

    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("ada");
    expect(screen.getByText("ada has blocked you.")).toBeDefined();
    expect(screen.queryByText("Private profile")).toBeNull();
    expect(screen.queryByRole("button")).toBeNull();
    expect(screen.queryByRole("link", { name: "Add friend" })).toBeNull();
  });

  it("tells a staff-hidden account's friend only that the profile isn't available, keeping Remove and Block", async () => {
    server.getPublicProfile.mockResolvedValueOnce(null);
    server.getPrivateProfile.mockResolvedValueOnce({
      username: "ada",
      avatarUrl: null,
      unavailable: true,
    });
    server.getMe.mockResolvedValueOnce({ username: "linus" } as MeResponse);
    server.getFriendStatus.mockResolvedValueOnce("friends");

    render(await PublicProfilePage(params("ada")));

    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("ada");
    expect(screen.getByText("This profile isn't available right now.")).toBeDefined();
    expect(screen.queryByText("Private profile")).toBeNull();
    expect(screen.queryByRole("link", { name: "Add friend" })).toBeNull();
    expect(screen.getAllByRole("button").map((b) => b.getAttribute("aria-label"))).toEqual([
      "More for ada",
    ]);
  });

  it("tells you it's your own private page, with no friend button, and where to make it public", async () => {
    server.getPublicProfile.mockResolvedValueOnce(null);
    server.getPrivateProfile.mockResolvedValueOnce({ username: "ada", avatarUrl: null });
    server.getMe.mockResolvedValueOnce({ username: "Ada" } as MeResponse);
    server.getFriendStatus.mockResolvedValueOnce("self");

    render(await PublicProfilePage(params("ada")));

    expect(screen.getByText("This is your private profile")).toBeDefined();
    expect(
      screen.getByRole("link", { name: "Make it public in Settings" }).getAttribute("href"),
    ).toBe("/settings#privacy");
    expect(screen.queryByRole("button", { name: /Add friend/ })).toBeNull();
  });

  it("shows the profile to a signed-out visitor, with no notice", async () => {
    server.getPublicProfile.mockResolvedValueOnce(ADA);
    server.getMe.mockResolvedValueOnce(null);

    render(await PublicProfilePage(params("ada")));

    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("ada");
    expect(screen.queryByText("This is your public profile")).toBeNull();
  });

  it("offers Add friend to a signed-out visitor, signing them in and back here", async () => {
    server.getPublicProfile.mockResolvedValueOnce(ADA);
    server.getMe.mockResolvedValueOnce(null);
    server.getFriendStatus.mockResolvedValueOnce(null); // the API's 401, signed out

    render(await PublicProfilePage(params("ada")));

    expect(screen.getByRole("link", { name: "Add friend" }).getAttribute("href")).toBe(
      "/api/auth/github?next=%2Fu%2Fada",
    );
  });

  it("shows where you stand with them when you're signed in", async () => {
    server.getPublicProfile.mockResolvedValueOnce(ADA);
    server.getMe.mockResolvedValueOnce({ username: "linus" } as MeResponse);
    server.getFriendStatus.mockResolvedValueOnce("incoming");

    render(await PublicProfilePage(params("ada")));

    expect(server.getFriendStatus).toHaveBeenCalledWith("ada");
    expect(screen.getByRole("button", { name: "Accept ada" })).toBeDefined();
  });

  it("shows no friend button on your own profile", async () => {
    server.getPublicProfile.mockResolvedValueOnce(ADA);
    server.getMe.mockResolvedValueOnce({ username: "ada" } as MeResponse);
    server.getFriendStatus.mockResolvedValueOnce("self");

    render(await PublicProfilePage(params("ada")));

    expect(screen.queryByRole("button", { name: /Add friend|Accept/ })).toBeNull();
    expect(screen.queryByRole("link", { name: "Add friend" })).toBeNull();
  });

  it("tells you it's your own public profile, in any case, and where to turn it off", async () => {
    server.getPublicProfile.mockResolvedValueOnce(ADA);
    server.getMe.mockResolvedValueOnce({ username: "Ada" } as MeResponse);

    render(await PublicProfilePage(params("ADA")));

    expect(screen.getByText("This is your public profile")).toBeDefined();
    expect(screen.getByRole("link", { name: "Turn it off in Settings" }).getAttribute("href")).toBe(
      "/settings#privacy",
    );
  });
});
