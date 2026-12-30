// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { SignupSources } from "./signup-sources";

afterEach(cleanup);

describe("SignupSources", () => {
  it("shows each source by month, oldest on the left, with under 5 as fewer than 5", () => {
    render(
      <SignupSources
        data={{
          months: [
            { month: "2026-11", counts: { github: 10, reddit: null } },
            { month: "2026-10", counts: { friend: 5 } },
          ],
        }}
      />,
    );

    const headers = screen.getAllByRole("columnheader").map((h) => h.textContent);
    expect(headers).toEqual(["Source", "October 2026", "November 2026"]);
    const cells = (source: string) =>
      within(screen.getByRole("row", { name: new RegExp(`^${source}`) }))
        .getAllByRole("cell")
        .map((c) => c.textContent);
    expect(cells("GitHub")).toEqual(["–none", "10"]);
    expect(cells("Reddit")).toEqual(["–none", "<5fewer than 5"]);
    expect(cells("A friend")).toEqual(["5", "–none"]);
  });

  it("says so when there's nothing yet, or it didn't load", () => {
    const { rerender } = render(<SignupSources data={{ months: [] }} />);
    expect(screen.getByText("No finished months with answers yet.")).toBeDefined();

    rerender(<SignupSources data={null} />);
    expect(screen.getByRole("alert").textContent).toContain("didn't load");
  });
});
