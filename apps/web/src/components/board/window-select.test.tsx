// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { WindowSelect } from "./window-select";

const { push } = vi.hoisted(() => ({ push: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));

beforeEach(() => push.mockReset());
afterEach(cleanup);

describe("WindowSelect", () => {
  it("is a labelled choice of the three rolling windows", () => {
    render(<WindowSelect range="day" />);
    const select = screen.getByRole("combobox", { name: "Time window" }) as HTMLSelectElement;

    expect(select.value).toBe("day");
    expect([...select.options].map((o) => o.textContent)).toEqual([
      "Last 24 hours",
      "Last 7 days",
      "Last 30 days",
    ]);
  });

  it("loads the chosen board without jumping to the top", () => {
    render(<WindowSelect range="day" />);

    fireEvent.change(screen.getByRole("combobox", { name: "Time window" }), {
      target: { value: "month" },
    });

    expect(push).toHaveBeenCalledWith("/leaderboard?range=month", { scroll: false });
  });

  it("stays on the friends board when you change the window", () => {
    render(<WindowSelect range="day" board="friends" />);

    fireEvent.change(screen.getByRole("combobox", { name: "Time window" }), {
      target: { value: "week" },
    });

    expect(push).toHaveBeenCalledWith("/leaderboard?range=week&board=friends", { scroll: false });
  });
});
