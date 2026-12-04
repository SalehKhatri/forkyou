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
});
