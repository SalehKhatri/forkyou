// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { Week } from "./week";

afterEach(cleanup);

describe("Week", () => {
  it("shows the sample week's days, today last", () => {
    render(<Week />);
    const days = screen.getByRole("region", { name: "Day by day" });
    const rows = within(days).getAllByRole("listitem");

    expect(rows.map((r) => r.textContent)).toEqual([
      "Sat1h 35m",
      "Sun18m",
      "Mon40m",
      "Tue3h 30m",
      "Wed4h 20m",
      "Thu6h 12m",
      "Today2h 14m",
    ]);
  });

  it("names the peak of the sample hours, in words and for screen readers", () => {
    render(<Week />);
    const heat = screen.getByRole("region", { name: "When you code" });

    expect(
      within(heat).getByText("Your peak is weekday afternoons, from 10 am to 6 pm."),
    ).toBeDefined();
    expect(
      within(heat).getByRole("img", {
        name: "A week of hours, darkest where there's no coding. Your peak is weekday afternoons, from 10 am to 6 pm.",
      }),
    ).toBeDefined();
  });

  it("shows the sample streak racing its record", () => {
    render(<Week />);
    const streak = screen.getByRole("region", { name: "Streak" });

    expect(within(streak).getByText("12 days")).toBeDefined();
    expect(within(streak).getByText("8 more days and you beat your record.")).toBeDefined();
    expect(
      within(streak).getByRole("img", {
        name: "A 12-day streak. Your record, 19 days, is marked on the track 7 days ahead.",
      }),
    ).toBeDefined();
  });

  it("has nothing to pick, unlike the profile", () => {
    render(<Week />);

    expect(screen.queryAllByRole("button")).toEqual([]);
    expect(screen.getByRole("link", { name: "See a full profile" }).getAttribute("href")).toBe(
      "/dashboard",
    );
  });
});
