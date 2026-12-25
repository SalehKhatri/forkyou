// @vitest-environment jsdom
import type { FriendsResponse, MeResponse } from "@forkyou/shared";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const server = vi.hoisted(() => ({ getMe: vi.fn(), getFriends: vi.fn() }));
vi.mock("@/lib/api.server", () => server);
vi.mock("@/lib/api.client", () => ({ api: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw new Error(`NEXT_REDIRECT ${to}`);
  },
  useRouter: () => ({ refresh: vi.fn() }),
}));

const { default: FriendsPage } = await import("./page");

afterEach(() => {
  cleanup();
  server.getMe.mockReset();
  server.getFriends.mockReset();
});

const ME = { username: "ada" } as MeResponse;
const person = (username: string) => ({
  username,
  avatarUrl: null,
  since: "2026-12-01T00:00:00.000Z",
});

describe("/friends", () => {
  it("sends a signed-out visitor to sign in, and back here afterwards", async () => {
    server.getMe.mockResolvedValue(null);

    await expect(FriendsPage()).rejects.toThrow("NEXT_REDIRECT /login?next=/friends");
  });

  it("lists your requests and friends, with your link and blocks left to Settings", async () => {
    server.getMe.mockResolvedValue(ME);
    server.getFriends.mockResolvedValue({
      friends: [person("linus")],
      incoming: [person("grace")],
      outgoing: [],
    } as unknown as FriendsResponse);

    render(await FriendsPage());

    expect(screen.getByRole("heading", { level: 1, name: "Friends" })).toBeDefined();
    expect(screen.getByText("linus")).toBeDefined();
    expect(screen.getByText("grace")).toBeDefined();
    expect(screen.getByRole("link", { name: "Settings" }).getAttribute("href")).toBe(
      "/settings#friends",
    );
  });

  it("says so when the lists don't load", async () => {
    server.getMe.mockResolvedValue(ME);
    server.getFriends.mockRejectedValue(new Error("down"));

    render(await FriendsPage());

    expect(screen.getByRole("alert").textContent).toContain("didn't load");
  });
});
