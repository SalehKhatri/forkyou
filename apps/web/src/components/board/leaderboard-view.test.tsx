// @vitest-environment jsdom
import type { LeaderboardEntry } from "@forkyou/shared";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LeaderboardView } from "./leaderboard-view";

const address = { search: "" };
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(address.search),
}));

beforeEach(() => {
  address.search = "";
  window.matchMedia = vi
    .fn()
    .mockReturnValue({ matches: true }) as unknown as typeof window.matchMedia;
});
afterEach(cleanup);

const row = (rank: number, username: string, minutes: number): LeaderboardEntry => ({
  rank,
  username,
  avatarUrl: null,
  totalSeconds: minutes * 60,
  topLanguage: null,
  online: false,
  style: "plain",
  title: null,
  badges: [],
});
const EVERYONE = [row(1, "linus", 900), row(2, "grace", 800), row(3, "ada", 300)];
const FRIENDS = [row(1, "ada", 300), row(2, "demo", 222)];
const ME = {
  username: "demo",
  avatarUrl: null,
  leaderboardHidden: false,
  leaderboardHiddenReason: null,
};

/** Radix tabs switch on mousedown, as a real click does. */
const pick = (name: string) =>
  act(async () => {
    fireEvent.mouseDown(screen.getByRole("tab", { name }), { button: 0 });
  });

describe("LeaderboardView", () => {
  it("opens on the top 100, and switches to your friends board, keeping it in the address", async () => {
    const replace = vi.spyOn(window.history, "replaceState");
    render(
      <LeaderboardView
        range="week"
        everyone={EVERYONE}
        friends={{ entries: FRIENDS, count: 1 }}
        me={ME}
        aside={null}
      />,
    );
    expect(screen.getByRole("list", { name: "Leaderboard, last 7 days" })).toBeDefined();

    await pick("Friends");

    expect(screen.getByRole("list", { name: "Friends board, last 7 days" })).toBeDefined();
    expect(screen.getByRole("heading", { name: "Among your friends this week" })).toBeDefined();
    expect(screen.getByText("2nd")).toBeDefined();
    expect(replace).toHaveBeenLastCalledWith(null, "", "/leaderboard?range=week&board=friends");
  });

  it("opens on the friends board when the address asks for it", () => {
    address.search = "?board=friends";
    render(
      <LeaderboardView
        range="day"
        everyone={EVERYONE}
        friends={{ entries: FRIENDS, count: 1 }}
        me={ME}
        aside={null}
      />,
    );

    expect(screen.getByRole("tab", { name: "Friends" }).getAttribute("aria-selected")).toBe("true");
    expect(screen.getByRole("list", { name: "Friends board, last 24 hours" })).toBeDefined();
  });

  it("nudges you to send your friend link while it's only you", () => {
    address.search = "?board=friends";
    render(
      <LeaderboardView
        range="day"
        everyone={EVERYONE}
        friends={{ entries: [row(1, "demo", 30)], count: 0 }}
        me={ME}
        aside={null}
      />,
    );

    expect(
      screen.getByRole("link", { name: "Send someone your friend link" }).getAttribute("href"),
    ).toBe("/settings#friends");
  });

  it("says nobody's coded yet when your friends have no time in the window", () => {
    address.search = "?board=friends";
    render(
      <LeaderboardView
        range="day"
        everyone={EVERYONE}
        friends={{ entries: [], count: 3 }}
        me={ME}
        aside={null}
      />,
    );

    expect(
      screen.getByText("Nobody here has coded in the last 24 hours yet. Be the first."),
    ).toBeDefined();
  });

  it("asks you to sign in for a friends board when you're signed out", async () => {
    render(
      <LeaderboardView range="day" everyone={EVERYONE} friends={null} me={null} aside={null} />,
    );

    await pick("Friends");

    expect(screen.getByRole("link", { name: "Sign in" }).getAttribute("href")).toBe(
      "/login?next=%2Fleaderboard%3Frange%3Dday%26board%3Dfriends",
    );
  });

  it("keeps a hidden account's own friends board, while the public one says it's hidden", async () => {
    render(
      <LeaderboardView
        range="day"
        everyone={EVERYONE}
        friends={{ entries: FRIENDS, count: 1 }}
        me={{ ...ME, leaderboardHidden: true }}
        aside={null}
      />,
    );
    expect(screen.getByText("You're hidden from the leaderboard.")).toBeDefined();

    await pick("Friends");

    expect(screen.queryByText("You're hidden from the leaderboard.")).toBeNull();
    expect(screen.getByRole("heading", { name: "Among your friends today" })).toBeDefined();
  });

  it("follows the address when it changes, after Back or a link to the other tab", async () => {
    const props = {
      range: "day",
      everyone: EVERYONE,
      friends: { entries: FRIENDS, count: 1 },
      me: ME,
      aside: null,
    } as const;
    address.search = "?board=friends";
    const { rerender } = render(<LeaderboardView {...props} />);

    address.search = "";
    rerender(<LeaderboardView {...props} />);

    expect(screen.getByRole("tab", { name: "Everyone" }).getAttribute("aria-selected")).toBe(
      "true",
    );
    expect(screen.getByRole("list", { name: "Leaderboard, last 24 hours" })).toBeDefined();
  });

  it("says the friends board couldn't load when you're signed in but it failed", () => {
    address.search = "?board=friends";
    render(<LeaderboardView range="day" everyone={EVERYONE} friends={null} me={ME} aside={null} />);

    expect(
      screen.getByText("Your friends board couldn't load. Try again in a minute."),
    ).toBeDefined();
    expect(screen.queryByRole("link", { name: "Sign in" })).toBeNull();
    expect(screen.queryByRole("heading", { name: "Your spot today" })).toBeNull();
  });

  it("doesn't say it's only you when your friend list couldn't load", () => {
    address.search = "?board=friends";
    render(
      <LeaderboardView
        range="day"
        everyone={EVERYONE}
        friends={{ entries: [row(1, "demo", 30)], count: null }}
        me={ME}
        aside={null}
      />,
    );

    expect(screen.queryByRole("link", { name: "Send someone your friend link" })).toBeNull();
    expect(screen.getByRole("list", { name: "Friends board, last 24 hours" })).toBeDefined();
  });

  it("shows the other board in the side card, so it never repeats the board beside it", async () => {
    render(
      <LeaderboardView
        range="day"
        everyone={EVERYONE}
        friends={{ entries: FRIENDS, count: 1 }}
        me={ME}
        aside={null}
      />,
    );
    expect(screen.getByRole("heading", { name: "Your friends" })).toBeDefined();
    expect(screen.queryByRole("heading", { name: "Top of the board" })).toBeNull();

    await pick("Friends");

    expect(screen.getByRole("heading", { name: "Top of the board" })).toBeDefined();
    expect(screen.queryByRole("heading", { name: "Your friends" })).toBeNull();
  });

  it("has no side card on either tab when you're signed out", async () => {
    render(
      <LeaderboardView range="day" everyone={EVERYONE} friends={null} me={null} aside={null} />,
    );
    expect(screen.queryByRole("heading", { name: "Your friends" })).toBeNull();

    await pick("Friends");

    expect(screen.queryByRole("heading", { name: "Top of the board" })).toBeNull();
  });
});
