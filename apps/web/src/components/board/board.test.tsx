// @vitest-environment jsdom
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
    const { container } = render(<Board entries={SAMPLE_BOARD} you="you" label="Leaderboard" />);

    const mine = container.querySelector("#me");
    expect(mine?.textContent).toContain("YOU");
    expect(mine?.textContent).toContain("you");
    expect(screen.getAllByText("YOU")).toHaveLength(1);
  });

  it("has Ember peek over your row, unless turned off", () => {
    const { container, rerender } = render(
      <Board entries={SAMPLE_BOARD} you="you" label="Leaderboard" />,
    );
    expect(container.querySelector('#me img[src="/brand/ember-happy.svg"]')).not.toBeNull();

    rerender(<Board entries={SAMPLE_BOARD} you="you" label="Leaderboard" peek={false} />);
    expect(container.querySelector('#me img[src="/brand/ember-happy.svg"]')).toBeNull();
    expect(container.querySelector("#me")?.textContent).toContain("YOU");
  });

  it("says so when the board is empty", () => {
    render(<Board entries={[]} label="Leaderboard" />);

    expect(
      screen.getByText("Nothing on the board yet. Open a file and start working."),
    ).toBeDefined();
    expect(screen.queryByRole("list")).toBeNull();
  });
});
