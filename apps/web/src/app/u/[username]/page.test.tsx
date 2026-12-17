// @vitest-environment jsdom
import type { MeResponse, PublicProfile } from "@forkyou/shared";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const server = vi.hoisted(() => ({ getPublicProfile: vi.fn(), getMe: vi.fn() }));
vi.mock("@/lib/api.server", () => server);
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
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
  server.getMe.mockReset();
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

  it("is the site's 404 when there's no profile to show", async () => {
    server.getPublicProfile.mockResolvedValueOnce(null);
    server.getMe.mockResolvedValueOnce(null);

    await expect(PublicProfilePage(params("nobody"))).rejects.toThrow("NEXT_NOT_FOUND");
    expect(server.getPublicProfile).toHaveBeenCalledWith("nobody");
  });

  it("shows the profile to a signed-out visitor, with no notice", async () => {
    server.getPublicProfile.mockResolvedValueOnce(ADA);
    server.getMe.mockResolvedValueOnce(null);

    render(await PublicProfilePage(params("ada")));

    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("ada");
    expect(screen.queryByText("This is your public profile")).toBeNull();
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
