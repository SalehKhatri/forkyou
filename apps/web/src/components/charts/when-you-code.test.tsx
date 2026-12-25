// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { WhenYouCode } from "./when-you-code";

function grid(cells: Array<[day: number, hour: number, seconds: number]>): number[][] {
  const g = Array.from({ length: 7 }, () => Array<number>(24).fill(0));
  for (const [d, h, s] of cells) {
    const row = g[d];
    if (row) row[h] = s;
  }
  return g;
}

const HEAT = grid([
  [1, 14, 42 * 60],
  [2, 15, 55 * 60],
  [2, 16, 30 * 60],
]);

beforeEach(() => {
  window.matchMedia = vi
    .fn()
    .mockReturnValue({ matches: true }) as unknown as typeof window.matchMedia;
});
afterEach(cleanup);

function pressed() {
  return screen.getAllByRole("button").filter((b) => b.getAttribute("aria-pressed") === "true");
}

describe("WhenYouCode", () => {
  it("has a cell per hour of the week, starting on the busiest", () => {
    render(<WhenYouCode heatmap={HEAT} range="7d" />);

    expect(screen.getByRole("region", { name: "When you code" })).toBeDefined();
    expect(screen.getAllByRole("button")).toHaveLength(7 * 24);
    expect(pressed().map((b) => b.getAttribute("aria-label"))).toEqual([
      "Wednesday, 3 pm to 4 pm: 55m",
    ]);
    expect(screen.getByText("Wednesday, 3 pm to 4 pm")).toBeDefined();
  });

  it("reads out a picked hour", () => {
    render(<WhenYouCode heatmap={HEAT} range="7d" />);

    fireEvent.click(screen.getByRole("button", { name: "Tuesday, 2 pm to 3 pm: 42m" }));

    expect(screen.getByText("Tuesday, 2 pm to 3 pm")).toBeDefined();
    expect(screen.getByText("42m")).toBeDefined();
  });

  it("is one tab stop, moved with the arrow keys", () => {
    render(<WhenYouCode heatmap={HEAT} range="7d" />);
    const start = screen.getByRole("button", { name: "Wednesday, 3 pm to 4 pm: 55m" });

    expect(screen.getAllByRole("button").filter((b) => b.tabIndex === 0)).toEqual([start]);

    fireEvent.keyDown(start, { key: "ArrowUp" });
    const up = screen.getByRole("button", { name: "Tuesday, 3 pm to 4 pm: 0m" });
    expect(document.activeElement).toBe(up);
    expect(up.tabIndex).toBe(0);

    fireEvent.keyDown(up, { key: "ArrowLeft" });
    expect(document.activeElement).toBe(
      screen.getByRole("button", { name: "Tuesday, 2 pm to 3 pm: 42m" }),
    );
    expect(screen.getByText("42m")).toBeDefined();
  });

  it("stops at the edges and jumps to the ends of a day", () => {
    render(<WhenYouCode heatmap={HEAT} range="7d" />);
    const start = screen.getByRole("button", { name: "Wednesday, 3 pm to 4 pm: 55m" });

    fireEvent.keyDown(start, { key: "End" });
    const end = screen.getByRole("button", { name: "Wednesday, 11 pm to 12 am: 0m" });
    expect(document.activeElement).toBe(end);

    fireEvent.keyDown(end, { key: "ArrowRight" });
    expect(document.activeElement).toBe(end);

    fireEvent.keyDown(end, { key: "Home" });
    expect(document.activeElement).toBe(
      screen.getByRole("button", { name: "Wednesday, 12 am to 1 am: 0m" }),
    );
  });

  it("has Ember name the peak", () => {
    render(<WhenYouCode heatmap={HEAT} range="7d" />);

    expect(screen.getByText("Your peak is weekday afternoons, from 2 pm to 5 pm.")).toBeDefined();
  });

  it("says a full hour every week over longer ranges", () => {
    render(<WhenYouCode heatmap={HEAT} range="30d" />);

    expect(screen.getByText("A full hour every week")).toBeDefined();
  });

  it("marks the hour it is now, after the page has loaded", () => {
    vi.useFakeTimers({ toFake: ["Date", "setInterval", "clearInterval"] });
    // A Thursday, 10:15 in the test's time zone: day 3 Monday first, hour 10.
    vi.setSystemTime(new Date(2026, 11, 24, 10, 15));
    try {
      render(<WhenYouCode heatmap={HEAT} range="7d" />);

      expect(
        screen.getByRole("button", { name: "Thursday, 10 am to 11 am: 0m, now" }),
      ).toBeDefined();
      expect(screen.getAllByRole("button", { name: /, now$/ })).toHaveLength(1);
      expect(screen.getByRole("button", { name: /, now$/ }).className).toContain(
        "border-led-accent",
      );

      act(() => {
        vi.setSystemTime(new Date(2026, 11, 24, 11, 0));
        vi.advanceTimersByTime(60_000);
      });
      expect(
        screen.getByRole("button", { name: "Thursday, 11 am to 12 pm: 0m, now" }),
      ).toBeDefined();
    } finally {
      vi.useRealTimers();
    }
  });
});
