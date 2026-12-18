// @vitest-environment jsdom
import type { FriendLinkOwner, MeResponse, PublicProfile } from "@forkyou/shared";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const server = vi.hoisted(() => ({
  getMe: vi.fn(),
  resolveFriendLink: vi.fn(),
  getPublicProfile: vi.fn(),
}));
vi.mock("@/lib/api.server", () => server);
const client = vi.hoisted(() => ({ api: vi.fn() }));
vi.mock("@/lib/api.client", () => client);
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
}));

const { default: FriendLinkPage, metadata } = await import("./page");
const { default: FriendLinkNotFound } = await import("./not-found");

const ADA: PublicProfile = {
  username: "ada",
  avatarUrl: null,
  boards: [],
  week: { totalSeconds: 0, topLanguage: null },
  codingNow: null,
  streak: 4,
  badges: [],
  row: { style: "plain", title: null, badges: [] },
};

const TOKEN = "t".repeat(43);
const params = (token = TOKEN) => ({ params: Promise.resolve({ token }) });
const owner = (status: FriendLinkOwner["status"]): FriendLinkOwner => ({
  username: "ada",
  avatarUrl: null,
  status,
});

beforeEach(() => {
  window.matchMedia = vi
    .fn()
    .mockReturnValue({ matches: true }) as unknown as typeof window.matchMedia;
  // By default you may not see their profile: off, and you're not friends yet.
  server.getPublicProfile.mockResolvedValue(null);
});
afterEach(() => {
  cleanup();
  server.getMe.mockReset();
  server.resolveFriendLink.mockReset();
  server.getPublicProfile.mockReset();
});

describe("/f/[token]", () => {
  it("asks search engines not to index it", () => {
    expect(metadata.robots).toEqual({ index: false });
  });

  it("asks you to sign in when you're signed out, and brings you back here", async () => {
    server.getMe.mockResolvedValueOnce(null);

    render(await FriendLinkPage(params()));

    expect(screen.getByRole("link", { name: "Continue with GitHub" }).getAttribute("href")).toBe(
      `/api/auth/github?next=${encodeURIComponent(`/f/${TOKEN}`)}`,
    );
    expect(server.resolveFriendLink).not.toHaveBeenCalled();
  });

  it("shows whose link it is and offers to add them through it", async () => {
    server.getMe.mockResolvedValueOnce({ username: "linus" } as MeResponse);
    server.resolveFriendLink.mockResolvedValueOnce(owner("none"));

    render(await FriendLinkPage(params()));

    expect(server.resolveFriendLink).toHaveBeenCalledWith(TOKEN);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("ada");
    expect(screen.getByText("ada wants to race you.")).toBeDefined();
    expect(screen.getByRole("button", { name: "Add friend" })).toBeDefined();
  });

  it("changes what Ember says once you've sent the request", async () => {
    server.getMe.mockResolvedValueOnce({ username: "linus" } as MeResponse);
    server.resolveFriendLink.mockResolvedValueOnce(owner("none"));
    client.api.mockResolvedValueOnce({ status: "pending" });

    render(await FriendLinkPage(params()));
    fireEvent.click(screen.getByRole("button", { name: "Add friend" }));

    expect(
      await screen.findByText("Sent. Once ada says yes, you race on one board."),
    ).toBeDefined();
    expect(client.api).toHaveBeenCalledWith("/v1/friends/requests", {
      method: "POST",
      body: JSON.stringify({ token: TOKEN }),
    });
  });

  it("says so when you're already friends", async () => {
    server.getMe.mockResolvedValueOnce({ username: "linus" } as MeResponse);
    server.resolveFriendLink.mockResolvedValueOnce(owner("friends"));

    render(await FriendLinkPage(params()));

    expect(screen.getByText("You and ada are friends. See you on the board.")).toBeDefined();
  });

  it("points you to Settings when it's your own link", async () => {
    server.getMe.mockResolvedValueOnce({ username: "ada" } as MeResponse);
    server.resolveFriendLink.mockResolvedValueOnce(owner("self"));

    render(await FriendLinkPage(params()));

    expect(screen.getByRole("link", { name: "Manage it in Settings" }).getAttribute("href")).toBe(
      "/settings#friends",
    );
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("shows their profile under the invite when you may see it", async () => {
    server.getMe.mockResolvedValueOnce({ username: "linus" } as MeResponse);
    server.resolveFriendLink.mockResolvedValueOnce(owner("none"));
    server.getPublicProfile.mockResolvedValueOnce(ADA);

    render(await FriendLinkPage(params()));

    expect(server.getPublicProfile).toHaveBeenCalledWith("ada");
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("ada");
    expect(screen.getByText("ada wants to race you.")).toBeDefined();
    expect(screen.getAllByRole("button", { name: "Add friend" })).toHaveLength(1);
    expect(screen.getByRole("region", { name: /on the board/i })).toBeDefined();
  });

  it("updates the line above their profile once you've sent the request", async () => {
    server.getMe.mockResolvedValueOnce({ username: "linus" } as MeResponse);
    server.resolveFriendLink.mockResolvedValueOnce(owner("none"));
    server.getPublicProfile.mockResolvedValueOnce(ADA);
    client.api.mockResolvedValueOnce({ status: "pending" });

    render(await FriendLinkPage(params()));
    fireEvent.click(screen.getByRole("button", { name: "Add friend" }));

    const line = await screen.findByText("Sent. Once ada says yes, you race on one board.");
    expect(line.getAttribute("role")).toBe("status");
  });

  it("points you to Settings above your own profile when it's your link", async () => {
    server.getMe.mockResolvedValueOnce({ username: "ada" } as MeResponse);
    server.resolveFriendLink.mockResolvedValueOnce(owner("self"));
    server.getPublicProfile.mockResolvedValueOnce(ADA);

    render(await FriendLinkPage(params()));

    expect(screen.getByRole("status").textContent).toBe(
      "This is your link. Send it to someone you want to race.",
    );
    expect(screen.getByRole("link", { name: "Manage it in Settings" }).getAttribute("href")).toBe(
      "/settings#friends",
    );
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("ada");
  });

  it("shows only the card when their profile is off and you're not friends", async () => {
    server.getMe.mockResolvedValueOnce({ username: "linus" } as MeResponse);
    server.resolveFriendLink.mockResolvedValueOnce(owner("none"));

    render(await FriendLinkPage(params()));

    expect(screen.queryByRole("region", { name: /on the board/i })).toBeNull();
    expect(screen.getByRole("button", { name: "Add friend" })).toBeDefined();
  });

  it("is a 404 for a link that doesn't exist, or a token that can't be one", async () => {
    server.getMe.mockResolvedValue({ username: "linus" } as MeResponse);
    server.resolveFriendLink.mockResolvedValueOnce(null);

    await expect(FriendLinkPage(params())).rejects.toThrow("NEXT_NOT_FOUND");
    await expect(FriendLinkPage(params("short"))).rejects.toThrow("NEXT_NOT_FOUND");
    expect(server.resolveFriendLink).toHaveBeenCalledTimes(1);
  });

  it("says a dead link doesn't work any more, the same whatever the reason", () => {
    render(<FriendLinkNotFound />);

    expect(
      screen.getByRole("heading", { name: "This friend link doesn't work any more" }),
    ).toBeDefined();
    expect(screen.queryByText(/blocked|replaced|turned off/i)).toBeNull();
  });
});
