// @vitest-environment jsdom
import type { LeaderboardEntry } from "@forkyou/shared";
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { SAMPLE_BOARD } from "@/lib/sample-board";
import { Board } from "./board";

afterEach(cleanup);

describe("Board", () => {
  it("is one ordered list of everyone on the board, labelled", () => {
    render(<Board entries={SAMPLE_BOARD} label="Leaderboard, last 24 hours" />);
    const list = screen.getByRole("list", { name: "Leaderboard, last 24 hours" });

    expect(list.tagName).toBe("OL");
    expect(within(list).getAllByRole("listitem")).toHaveLength(16);
  });

  it("gives the top three their medals and everyone else a rank", () => {
    render(<Board entries={SAMPLE_BOARD} label="Leaderboard" />);
    const rows = screen.getAllByRole("listitem");

    expect(
      within(rows[0] as HTMLElement).getByRole("img", { name: "Gold, first place" }),
    ).toBeDefined();
    expect(
      within(rows[2] as HTMLElement).getByRole("img", { name: "Bronze, third place" }),
    ).toBeDefined();
    expect(rows[3]?.textContent).toContain("Rank 04");
    expect(rows[3]?.textContent).toContain("demo");
    expect(rows[3]?.textContent).toContain("TypeScript");
    expect(rows[3]?.textContent).toContain("18h 2m");
  });

  it("marks who's coding now", () => {
    render(<Board entries={SAMPLE_BOARD} label="Leaderboard" />);
    const rows = screen.getAllByRole("listitem");

    expect(within(rows[0] as HTMLElement).getByRole("img", { name: "Coding now" })).toBeDefined();
    expect(within(rows[1] as HTMLElement).queryByRole("img", { name: "Coding now" })).toBeNull();
  });

  it("shows the style, title and pinned badges each person chose", () => {
    const { container } = render(<Board entries={SAMPLE_BOARD} label="Leaderboard" />);
    const ada = screen.getAllByRole("listitem")[0] as HTMLElement;

    expect(ada.querySelector("[data-style]")?.getAttribute("data-style")).toBe("gold");
    expect(within(ada).getByText("Top-10 regular")).toBeDefined();
    expect(
      within(ada)
        .getAllByRole("img")
        .map((i) => i.getAttribute("alt"))
        .filter((name) => name && !name.includes("place")),
    ).toEqual(["Top 10 II", "Centurion", "Polyglot III"]);
    expect(container.querySelectorAll('[data-style="plain"]')).toHaveLength(12);
  });

  it("leaves a plain row without a title or pins", () => {
    render(<Board entries={SAMPLE_BOARD} label="Leaderboard" />);
    const rook = screen.getAllByRole("listitem")[4] as HTMLElement;

    expect(rook.querySelector("[data-style]")?.getAttribute("data-style")).toBe("plain");
    expect(rook.textContent).toBe("Rank 05RrookPython15h 47m");
  });

  it("marks your row, and only yours, as you", () => {
    const { container } = render(
      <Board entries={SAMPLE_BOARD} yourUsername="you" label="Leaderboard" />,
    );

    const mine = container.querySelector("#me");
    expect(mine?.textContent).toContain("YOU");
    expect(mine?.textContent).toContain("you");
    expect(screen.getAllByText("YOU")).toHaveLength(1);
  });

  it("has Ember peek over your row, unless turned off", () => {
    const { container, rerender } = render(
      <Board entries={SAMPLE_BOARD} yourUsername="you" label="Leaderboard" />,
    );
    expect(container.querySelector('#me img[src="/brand/ember-happy.svg"]')).not.toBeNull();

    rerender(<Board entries={SAMPLE_BOARD} yourUsername="you" label="Leaderboard" peek={false} />);
    expect(container.querySelector('#me img[src="/brand/ember-happy.svg"]')).toBeNull();
    expect(container.querySelector("#me")?.textContent).toContain("YOU");
  });

  // jsdom doesn't lay anything out, so these check the classes that keep a row readable at any
  // width.
  it("keeps a long time like 123h 45m on one line", () => {
    const entry = { ...(SAMPLE_BOARD[0] as LeaderboardEntry), totalSeconds: 123 * 3600 + 45 * 60 };
    render(<Board entries={[entry]} label="Leaderboard" />);

    expect(screen.getByText("123h 45m").className).toContain("whitespace-nowrap");
  });

  it("drops the picture, not the name, when the board is very narrow", () => {
    render(<Board entries={SAMPLE_BOARD.slice(0, 1)} label="Leaderboard" />);
    const row = screen.getByRole("listitem");

    expect(row.querySelector("[data-cell='avatar']")?.className).toContain("hidden @2xs:flex");
    expect(document.querySelector("[data-cell='avatar-header']")?.className).toContain(
      "hidden @2xs:block",
    );
  });

  it("shows how each person moved after their name, in words for screen readers", () => {
    render(<Board entries={SAMPLE_BOARD} label="Leaderboard" range="week" />);
    const row = (name: string) =>
      screen.getAllByRole("listitem").find((li) => li.textContent?.includes(name));

    expect(row("linus")?.textContent).toContain("Up 1 place since yesterday");
    expect(row("grace")?.textContent).toContain("Down 1 place since yesterday");
    expect(row("demo")?.textContent).toContain("New on the board since yesterday");
    expect(row("rook")?.textContent).not.toMatch(/since yesterday/);
  });

  it("keeps the screen-reader movement apart from the name and the title", () => {
    render(<Board entries={SAMPLE_BOARD} label="Leaderboard" range="week" />);
    const linus = screen.getAllByRole("listitem").find((li) => li.textContent?.includes("linus"));

    expect(linus?.textContent).toContain(" Up 1 place since yesterday.");
    expect(linus?.textContent).not.toMatch(/linusUp/);
  });

  it("shows no movement on a board that doesn't say which board it is", () => {
    render(<Board entries={SAMPLE_BOARD} label="Leaderboard" />);

    expect(screen.queryByText(/since yesterday/)).toBeNull();
  });

  it("links the row of someone with a public profile to it, as one link named for them", () => {
    const ada = { ...(SAMPLE_BOARD[0] as LeaderboardEntry), displayName: null, hasProfile: true };
    const grace = { ...(SAMPLE_BOARD[1] as LeaderboardEntry), hasProfile: false };
    render(<Board entries={[ada, grace]} label="Leaderboard" />);
    const [first, second] = screen.getAllByRole("listitem") as HTMLElement[];

    const links = within(first as HTMLElement).getAllByRole("link");
    expect(links).toHaveLength(1);
    expect(links[0]?.textContent).toBe(ada.username);
    expect(links[0]?.getAttribute("href")).toBe(`/u/${ada.username}`);
    expect(within(second as HTMLElement).queryByRole("link")).toBeNull();
  });

  it("doesn't link a row when the server doesn't say there's a profile", () => {
    const { hasProfile: _, ...old } = { ...(SAMPLE_BOARD[0] as LeaderboardEntry) };
    render(<Board entries={[old]} label="Leaderboard" />);

    expect(screen.queryByRole("link")).toBeNull();
  });

  it("says so when the board is empty", () => {
    render(<Board entries={[]} label="Leaderboard" />);

    expect(
      screen.getByText("Nothing on the board yet. Open a file and start working."),
    ).toBeDefined();
    expect(screen.queryByRole("list")).toBeNull();
  });
});
