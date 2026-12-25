// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DayByDay } from "./day-by-day";

const H = 3600;
const WEEK = [
  { day: "2026-11-14", seconds: H + 35 * 60 },
  { day: "2026-11-15", seconds: 18 * 60 },
  { day: "2026-11-16", seconds: 0 },
  { day: "2026-11-17", seconds: 3 * H + 30 * 60 },
  { day: "2026-11-18", seconds: 4 * H + 20 * 60 },
  { day: "2026-11-19", seconds: 6 * H + 12 * 60 },
  { day: "2026-11-20", seconds: 2 * H + 14 * 60 },
];

beforeEach(() => {
  window.matchMedia = vi
    .fn()
    .mockReturnValue({ matches: true }) as unknown as typeof window.matchMedia;
});
afterEach(cleanup);

function renderWeek() {
  render(
    <DayByDay
      days={WEEK}
      range="7d"
      today="2026-11-20"
      dailyAverageSeconds={3 * H + 2 * 60}
      bestDaySeconds={6 * H + 12 * 60}
    />,
  );
}

describe("DayByDay", () => {
  it("has a row per day, named in full, with the best day picked", () => {
    renderWeek();

    expect(screen.getByRole("region", { name: "Day by day" })).toBeDefined();
    expect(screen.getAllByRole("button")).toHaveLength(7);
    expect(
      screen
        .getByRole("button", { name: "Thursday, 19 November: 6h 12m" })
        .getAttribute("aria-pressed"),
    ).toBe("true");
    expect(
      screen.getByText(
        "Thursday, 19 November: 6h 12m. Your best day this week. I'm wearing the shades for it.",
      ),
    ).toBeDefined();
  });

  it("has Ember compare a picked day with the average", () => {
    renderWeek();

    fireEvent.click(screen.getByRole("button", { name: "Tuesday, 17 November: 3h 30m" }));

    expect(
      screen
        .getByRole("button", { name: "Tuesday, 17 November: 3h 30m" })
        .getAttribute("aria-pressed"),
    ).toBe("true");
    expect(
      screen.getByText("Tuesday, 17 November: 3h 30m. 28m above your daily average."),
    ).toBeDefined();
  });

  it("calls today's row Today", () => {
    renderWeek();

    fireEvent.click(screen.getByRole("button", { name: "Friday, 20 November: 2h 14m" }));

    expect(screen.getByText("Today")).toBeDefined();
    expect(
      screen.getByText("Friday, 20 November: 2h 14m. So far today. The day isn't over yet."),
    ).toBeDefined();
  });

  it("shows the API's daily average and best day", () => {
    renderWeek();

    expect(screen.getByText("Daily average").nextElementSibling?.textContent).toBe("3h 2m");
    expect(screen.getByText("Best day").nextElementSibling?.textContent).toBe("6h 12m");
  });

  it("keeps the page buttons' room, unseen and unreachable, when there's only one page", () => {
    renderWeek();

    // Hidden from the accessibility tree and inert: no buttons to find, nothing to tab to.
    expect(screen.queryByRole("button", { name: "Earlier days" })).toBeNull();
    const kept = screen.getByText("Earlier").closest("span[inert]");
    expect(kept?.className).toContain("invisible");
  });

  it("explains the lights per range", () => {
    renderWeek();
    expect(screen.getByText("Each light is 30 minutes. Pick a day.")).toBeDefined();
    cleanup();

    render(
      <DayByDay
        days={WEEK}
        range="365d"
        today="2026-11-20"
        dailyAverageSeconds={0}
        bestDaySeconds={0}
      />,
    );
    expect(screen.getByText("Each light is 10 hours. Pick a month.")).toBeDefined();
    expect(screen.getByRole("button", { name: "November 2026: 18h 9m" })).toBeDefined();
  });

  it("shows 30 days seven at a time, running on from the oldest, every page full", () => {
    const month = Array.from({ length: 30 }, (_, k) => ({
      day: new Date(Date.UTC(2026, 9, 22 + k)).toISOString().slice(0, 10),
      seconds: H,
    }));
    render(
      <DayByDay
        days={month}
        range="30d"
        today="2026-11-20"
        dailyAverageSeconds={H}
        bestDaySeconds={H}
      />,
    );
    const earlier = screen.getByRole("button", { name: "Earlier days" });
    const later = screen.getByRole("button", { name: "Later days" });
    const rows = () => screen.getAllByRole("button", { pressed: false }).length + 1;

    expect(screen.getByText("14 to 20 Nov")).toBeDefined();
    expect(rows()).toBe(7);
    expect((later as HTMLButtonElement).disabled).toBe(true);

    fireEvent.click(earlier);
    expect(screen.getByText("12 to 18 Nov")).toBeDefined();
    expect(screen.getByRole("button", { name: "Wednesday, 18 November: 1h 0m" })).toBeDefined();

    fireEvent.click(earlier);
    fireEvent.click(earlier);
    fireEvent.click(earlier);
    expect(screen.getByText("22 to 28 Oct")).toBeDefined();
    expect(rows()).toBe(7);
    expect((earlier as HTMLButtonElement).disabled).toBe(true);

    fireEvent.click(later);
    expect(screen.getByText("29 Oct to 4 Nov")).toBeDefined();
  });
});
