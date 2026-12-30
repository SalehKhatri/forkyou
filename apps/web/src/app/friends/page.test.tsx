// @vitest-environment jsdom
import type { FriendsResponse, MeResponse } from "@forkyou/shared";
import { cleanup, render, screen, within } from "@testing-library/react";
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

const ME = { username: "ada", leaderboardHidden: false } as MeResponse;
const person = (username: string) => ({
  username,
  avatarUrl: null,
  since: "2026-12-01T00:00:00.000Z",
});
const lists = (over: Partial<FriendsResponse>) =>
  ({ friends: [], incoming: [], outgoing: [], blocked: [], ...over }) as unknown as FriendsResponse;

describe("/friends", () => {
  it("sends a signed-out visitor to sign in, and back here afterwards", async () => {
    server.getMe.mockResolvedValue(null);

    await expect(FriendsPage()).rejects.toThrow("NEXT_REDIRECT /login?next=/friends");
  });

  it("sends an account that hasn't done the welcome step there first", async () => {
    server.getMe.mockResolvedValue({ ...ME, welcomed: false });

    await expect(FriendsPage()).rejects.toThrow("NEXT_REDIRECT /welcome?next=%2Ffriends");
  });

  it("shows requests for you on top, your count and link, then friends, sent and blocked", async () => {
    server.getMe.mockResolvedValue(ME);
    server.getFriends.mockResolvedValue(
      lists({
        friends: [person("linus")],
        incoming: [person("grace")],
        outgoing: [person("ken")],
        blocked: [person("rook")],
      }),
    );

    render(await FriendsPage());

    expect(screen.getByRole("heading", { level: 1, name: "Friends." })).toBeDefined();
    expect(screen.getByText("1 friend")).toBeDefined();
    expect(screen.getByRole("button", { name: "Copy your profile link" })).toBeDefined();
    expect(screen.getByRole("link", { name: "Friends board" }).getAttribute("href")).toBe(
      "/leaderboard?range=week&board=friends",
    );
    for (const heading of [
      "Requests for you (1)",
      "Your friends (1)",
      "Requests you sent (1)",
      "Blocked (1)",
    ]) {
      expect(screen.getByRole("heading", { level: 2, name: heading })).toBeDefined();
    }
    const requests = screen.getByRole("heading", { name: "Requests for you (1)" });
    const count = screen.getByText("1 friend");
    expect(requests.compareDocumentPosition(count) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(
      within(screen.getByRole("region", { name: "Blocked" })).getByRole("button", {
        name: "Unblock rook",
      }),
    ).toBeDefined();
  });

  it("has a sleepy Ember, the link to send and empty cards when you have nobody yet", async () => {
    server.getMe.mockResolvedValue(ME);
    server.getFriends.mockResolvedValue(lists({}));

    render(await FriendsPage());

    expect(screen.getByText("0 friends")).toBeDefined();
    expect(screen.getByText("Send your profile link to the people you know.")).toBeDefined();
    expect(screen.getByRole("button", { name: "Copy your profile link" })).toBeDefined();
    expect(screen.queryByRole("link", { name: "Friends board" })).toBeNull();
    // The cards are always there, each saying what's in it.
    for (const heading of ["Your friends (0)", "Requests you sent (0)", "Blocked (0)"]) {
      expect(screen.getByRole("heading", { level: 2, name: heading })).toBeDefined();
    }
    expect(screen.getByText("No friends yet.")).toBeDefined();
    expect(screen.getByText("No requests waiting.")).toBeDefined();
    expect(screen.getByText("You haven't blocked anyone.")).toBeDefined();
    expect(screen.queryByRole("heading", { name: /Requests for you/ })).toBeNull();
  });

  it("offers no profile link while staff hide you, and says why", async () => {
    server.getMe.mockResolvedValue({ ...ME, leaderboardHidden: true } as MeResponse);
    server.getFriends.mockResolvedValue(lists({ friends: [person("linus")] }));

    render(await FriendsPage());

    expect(screen.queryByRole("button", { name: "Copy your profile link" })).toBeNull();
    expect(screen.getByText(/new friends can't add you/)).toBeDefined();
  });

  it("says so when the lists don't load", async () => {
    server.getMe.mockResolvedValue(ME);
    server.getFriends.mockRejectedValue(new Error("down"));

    render(await FriendsPage());

    expect(screen.getByRole("alert").textContent).toContain("didn't load");
  });
});
