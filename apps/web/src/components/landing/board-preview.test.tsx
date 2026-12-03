// @vitest-environment jsdom
import type { LeaderboardEntry } from "@forkyou/shared";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { BoardPreview, codingNowLabel } from "./board-preview";

afterEach(cleanup);

function entry(rank: number, username: string, hours: number): LeaderboardEntry {
  return {
    rank,
    username,
    avatarUrl: null,
    totalSeconds: hours * 3600,
    topLanguage: "typescript",
    online: false,
  };
}

describe("codingNowLabel", () => {
  it("counts people, in the singular for one", () => {
    expect(codingNowLabel(37)).toBe("37 people coding right now");
    expect(codingNowLabel(1)).toBe("1 person coding right now");
  });

  it("says nothing when nobody is coding, rather than '0 people'", () => {
    expect(codingNowLabel(0)).toBeNull();
  });
});

describe("BoardPreview", () => {
  it("shows the top five of this week's board, with medals for the first three", () => {
    const entries = [1, 2, 3, 4, 5, 6].map((r) => entry(r, `dev${r}`, 30 - r));
    render(<BoardPreview entries={entries} />);

    const rows = screen.getAllByRole("listitem");
    expect(rows).toHaveLength(5);
    expect(screen.getByRole("img", { name: "Gold, first place" })).toBeDefined();
    expect(screen.getByRole("img", { name: "Bronze, third place" })).toBeDefined();
    expect(rows[3]?.textContent).toContain("04");
    expect(rows[0]?.textContent).toContain("29h 0m");
    expect(screen.queryByText("dev6")).toBeNull();
  });

  it("names each top language for screen readers", () => {
    render(<BoardPreview entries={[entry(1, "ada", 31)]} />);

    expect(screen.getByRole("img", { name: "TypeScript" })).toBeDefined();
  });

  it("invites the first session when the board is empty", () => {
    render(<BoardPreview entries={[]} />);

    expect(
      screen.getByText("Nothing on the board yet. Open a file and start working."),
    ).toBeDefined();
    expect(screen.queryByRole("list")).toBeNull();
  });
});
