// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { WindowSelect } from "./window-select";

const { push } = vi.hoisted(() => ({ push: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));

beforeEach(() => push.mockReset());
afterEach(cleanup);

function choose(current: string, next: string) {
  fireEvent.keyDown(screen.getByRole("button", { name: `Time window ${current}` }), {
    key: "Enter",
  });
  fireEvent.click(screen.getByRole("menuitemradio", { name: next }));
}

describe("WindowSelect", () => {
  it("is a labelled choice of the three rolling windows, the current one checked", () => {
    render(<WindowSelect range="day" />);

    fireEvent.keyDown(screen.getByRole("button", { name: "Time window Last 24 hours" }), {
      key: "Enter",
    });

    expect(screen.getAllByRole("menuitemradio").map((o) => o.textContent)).toEqual([
      "Last 24 hours",
      "Last 7 days",
      "Last 30 days",
    ]);
    expect(
      screen.getByRole("menuitemradio", { name: "Last 24 hours" }).getAttribute("aria-checked"),
    ).toBe("true");
  });

  it("loads the chosen board without jumping to the top", () => {
    render(<WindowSelect range="day" />);

    choose("Last 24 hours", "Last 30 days");

    expect(push).toHaveBeenCalledWith("/leaderboard?range=month", { scroll: false });
  });

  it("stays on the friends board when you change the window", () => {
    render(<WindowSelect range="day" board="friends" />);

    choose("Last 24 hours", "Last 7 days");

    expect(push).toHaveBeenCalledWith("/leaderboard?range=week&board=friends", { scroll: false });
  });
});
