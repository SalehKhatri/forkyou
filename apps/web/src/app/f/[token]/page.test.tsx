// @vitest-environment jsdom
import type { FriendLinkOwner, MeResponse } from "@forkyou/shared";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const server = vi.hoisted(() => ({ getMe: vi.fn(), resolveFriendLink: vi.fn() }));
vi.mock("@/lib/api.server", () => server);
const client = vi.hoisted(() => ({ api: vi.fn() }));
vi.mock("@/lib/api.client", () => client);
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
}));

const { default: FriendLinkPage, metadata } = await import("./page");

const TOKEN = "t".repeat(43);
const params = (token = TOKEN) => ({ params: Promise.resolve({ token }) });
const owner = (status: FriendLinkOwner["status"]): FriendLinkOwner => ({
  username: "ada",
  avatarUrl: null,
  status,
});

afterEach(() => {
  cleanup();
  server.getMe.mockReset();
  server.resolveFriendLink.mockReset();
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

  it("is the site's 404 for a link that doesn't exist, or a token that can't be one", async () => {
    server.getMe.mockResolvedValue({ username: "linus" } as MeResponse);
    server.resolveFriendLink.mockResolvedValueOnce(null);

    await expect(FriendLinkPage(params())).rejects.toThrow("NEXT_NOT_FOUND");
    await expect(FriendLinkPage(params("short"))).rejects.toThrow("NEXT_NOT_FOUND");
    expect(server.resolveFriendLink).toHaveBeenCalledTimes(1);
  });
});
