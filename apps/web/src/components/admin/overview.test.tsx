// @vitest-environment jsdom
import type { StaffOverview } from "@forkyou/shared";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { Overview } from "./overview";

afterEach(cleanup);

const DATA: StaffOverview = {
  generatedAt: "2026-12-03T12:00:00.000Z",
  users: { total: 1284, staff: 12, hiddenFromLeaderboard: 2 },
  activeUsers: { today: 214, week: 611, month: 903 },
  onlineNow: 37,
  days: [
    { day: "2026-12-01", signups: 4, activeUsers: 180, seconds: 900 * 3600 },
    { day: "2026-12-02", signups: 9, activeUsers: 240, seconds: 1100 * 3600 },
    { day: "2026-12-03", signups: 2, activeUsers: 214, seconds: 950 * 3600 },
  ],
  languages: [
    { language: "typescript", seconds: 1842 * 3600 },
    { language: "rust", seconds: 40 * 60 },
  ],
  editors: [{ editor: "vscode", seconds: 1842 * 3600 }],
};

describe("Overview", () => {
  it("shows the accounts and who coded", () => {
    render(<Overview data={DATA} />);
    const tile = (label: string) => screen.getByText(label).parentElement?.textContent;

    expect(tile("Accounts")).toBe("Accounts1,28412 staff · 2 hidden");
    expect(tile("Coded today")).toBe("Coded today214UTC day so far");
    expect(tile("This week")).toBe("This week611last 7 days");
    expect(tile("This month")).toBe("This month903last 30 days");
    expect(tile("who show it")).toBe("Coding right now37who show it");
  });

  it("opens the chart on the latest day, and reads out a picked one", () => {
    render(<Overview data={DATA} />);
    const chart = screen.getByRole("region", { name: "People coding, last 30 days" });

    expect(within(chart).getByText("3 Dec 2026")).toBeDefined();
    expect(within(chart).getByText("950h")).toBeDefined();

    fireEvent.click(within(chart).getByRole("button", { name: "2 Dec 2026: 240 coded" }));

    expect(within(chart).getByText("2 Dec 2026")).toBeDefined();
    expect(within(chart).getByText("1,100h")).toBeDefined();
    expect(within(chart).getByText("9")).toBeDefined();
  });

  it("lists the top languages and editors in hours", () => {
    render(<Overview data={DATA} />);
    const languages = screen.getByRole("region", { name: "Top languages" });
    const editors = screen.getByRole("region", { name: "Editors" });

    expect(
      within(languages)
        .getAllByRole("listitem")
        .map((li) => li.textContent),
    ).toEqual(["TypeScript1,842h", "Rust40m"]);
    expect(within(editors).getByText("VS Code")).toBeDefined();
    expect(within(editors).getByText("1,842h")).toBeDefined();
  });

  it("says so when nothing has been coded", () => {
    render(<Overview data={{ ...DATA, languages: [], editors: [] }} />);

    expect(screen.getByText("Nothing coded yet.")).toBeDefined();
    expect(screen.getByText("No sessions this week.")).toBeDefined();
  });
});
