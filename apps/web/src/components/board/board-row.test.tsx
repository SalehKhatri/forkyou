// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { BoardRow, type BoardRowEntry } from "./board-row";

afterEach(cleanup);

const ENTRY: BoardRowEntry = {
  username: "ada",
  avatarUrl: null,
  topLanguage: null,
  online: false,
  rank: 7,
  totalSeconds: 3600,
};

describe("BoardRow", () => {
  it("drops the rank column off the board, and always shows the picture", () => {
    const { container } = render(<BoardRow entry={{ ...ENTRY, rank: null }} link={false} />);

    expect(screen.queryByText("Rank")).toBeNull();
    expect(container.querySelector("[data-style]")?.children).toHaveLength(5);
    expect(container.querySelector("[data-cell='avatar']")?.className).toBe("flex");
  });

  it("keeps the rank column on the board, and hides the picture when narrow", () => {
    const { container } = render(<BoardRow entry={ENTRY} link={false} />);

    expect(screen.getByText("Rank")).toBeDefined();
    expect(container.querySelector("[data-style]")?.children).toHaveLength(6);
    expect(container.querySelector("[data-cell='avatar']")?.className).toBe("hidden @2xs:flex");
  });
});
