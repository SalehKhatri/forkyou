// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import OldFriendLinkPage, { metadata } from "./page";

afterEach(cleanup);

describe("an old friend link's page (ADR 0030)", () => {
  it("says friend links are gone and to ask for a profile link", () => {
    render(<OldFriendLinkPage />);

    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Friend links are gone");
    expect(screen.getByText(/ask them for their profile link/i)).toBeTruthy();
    expect(screen.getByRole("link", { name: "See the board" }).getAttribute("href")).toBe(
      "/leaderboard",
    );
  });

  it("keeps the page out of search engines", () => {
    expect(metadata.robots).toEqual({ index: false });
  });
});
