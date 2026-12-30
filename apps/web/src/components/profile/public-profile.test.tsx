// @vitest-environment jsdom
import type { PublicProfile as Profile } from "@forkyou/shared";
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PublicProfile } from "./public-profile";

const H = 3600;

const ADA: Profile = {
  username: "ada",
  avatarUrl: null,
  boards: [
    { range: "week", rank: 4, totalSeconds: 30 * H, previousRank: 5 },
    { range: "day", rank: 2, totalSeconds: 5 * H, previousRank: null },
  ],
  week: { totalSeconds: 30 * H, topLanguage: "rust" },
  codingNow: { language: "rust" },
  streak: 12,
  badges: [
    { badge: "kindling", tier: 1 },
    { badge: "polyglot", tier: 2 },
  ],
  row: { style: "ember", title: null, badges: [{ badge: "polyglot", tier: 2 }] },
};

/** ada with nothing public this week: no boards, no streak, no badges. */
const QUIET: Profile = {
  ...ADA,
  boards: [],
  week: { totalSeconds: 0, topLanguage: null },
  codingNow: null,
  streak: 0,
  badges: [],
  row: { style: "plain", title: null, badges: [] },
};

beforeEach(() => {
  window.matchMedia = vi
    .fn()
    .mockReturnValue({ matches: true }) as unknown as typeof window.matchMedia;
});
afterEach(cleanup);

describe("PublicProfile", () => {
  it("names them, with their top language and what they're coding in now", () => {
    render(<PublicProfile profile={ADA} />);

    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("ada");
    expect(screen.getByText("Coding in Rust now")).toBeDefined();
    const header = screen.getByRole("region", { name: "ada" });
    expect(within(header).getByText("Rust")).toBeDefined();
  });

  it("heads with their display name and username, and puts the name on their rows", () => {
    render(<PublicProfile profile={{ ...ADA, displayName: "Ada Lovelace" }} />);

    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Ada Lovelace, @ada");
    expect(screen.getAllByText("Ada Lovelace", { selector: "li bdi" }).length).toBeGreaterThan(0);
  });

  it("says each fact once: the rank and time are only on the board panel", () => {
    render(<PublicProfile profile={ADA} />);

    expect(screen.queryByRole("heading", { name: "Rank this week" })).toBeNull();
    expect(screen.queryByRole("heading", { name: "Top language" })).toBeNull();
    expect(screen.getAllByText("30h 0m")).toHaveLength(1);
    expect(screen.queryByText(/this week$/)).toBeNull();
  });

  it("shows the streak as a number of days, never when it started or the longest", () => {
    render(<PublicProfile profile={ADA} />);

    expect(screen.getByRole("region", { name: "Streak" }).textContent).toContain("12 days");
    expect(screen.getByRole("img", { name: "ada has coded 12 days in a row." })).toBeDefined();
    expect(screen.queryByText("Started")).toBeNull();
    expect(screen.queryByText("Longest")).toBeNull();
    expect(screen.queryByText(/Record/)).toBeNull();
  });

  it("shows only the badges they've earned, with no progress", () => {
    render(<PublicProfile profile={ADA} />);
    const shelf = screen.getByRole("list", { name: "ada's badges" });

    expect(
      within(shelf)
        .getAllByRole("img")
        .map((i) => i.getAttribute("alt")),
    ).toEqual(["Kindling, earned: 7 days", "Polyglot II, earned: 8 languages"]);
    expect(screen.getByText("2 earned")).toBeDefined();
    expect(screen.queryByText(/^Next:/)).toBeNull();
  });

  it("draws their row on each board they're on, shortest window first, linking to the board", () => {
    render(<PublicProfile profile={ADA} />);
    const boards = screen.getByRole("region", { name: "ON THE BOARD" });
    const links = within(boards).getAllByRole("link");

    expect(links.map((l) => [l.textContent, l.getAttribute("href")])).toEqual([
      ["Last 24 hours", "/leaderboard?range=day"],
      ["Last 7 days", "/leaderboard?range=week"],
    ]);
    const rows = within(boards).getAllByRole("listitem");
    expect(rows[0]?.textContent).toContain("5h 0m");
    expect(rows[0]?.textContent).toContain("New on the board in the last hour.");
    expect(rows[1]?.textContent).toContain("Rank 04");
    expect(rows[1]?.textContent).toContain("30h 0m");
    expect(rows[1]?.querySelector('[data-style="ember"]')).not.toBeNull();
  });

  it("says so when they're on no board, with no badges and no streak", () => {
    render(<PublicProfile profile={QUIET} />);

    expect(screen.getByText("Not in the top 100 on any board right now.")).toBeDefined();
    expect(screen.getByText("None yet.")).toBeDefined();
    const streak = screen.getByRole("region", { name: "Streak" });
    expect(streak.textContent).toBe("Streak0 days");
    expect(within(streak).queryByRole("img")).toBeNull();
    expect(screen.queryByRole("img", { name: "Coding now" })).toBeNull();
  });

  it("names the week's top language once, in the header, never on a row it could disagree with", () => {
    render(<PublicProfile profile={ADA} />);
    const boards = screen.getByRole("region", { name: "ON THE BOARD" });
    const [day, week] = within(boards).getAllByRole("listitem");

    expect(day?.textContent).not.toContain("Rust");
    expect(week?.textContent).not.toContain("Rust");
    expect(within(screen.getByRole("region", { name: "ada" })).getByText("Rust")).toBeDefined();
  });

  it("never links their own row to the page it's on", () => {
    render(<PublicProfile profile={ADA} />);

    expect(screen.queryByRole("link", { name: "ada" })).toBeNull();
  });
});
