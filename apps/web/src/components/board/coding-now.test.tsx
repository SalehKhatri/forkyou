// @vitest-environment jsdom
import type { OnlineUser } from "@forkyou/shared";
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { CodingNow } from "./coding-now";

afterEach(cleanup);

function user(username: string, language: string | null): OnlineUser {
  return { username, avatarUrl: null, language, lastSeenAt: "2026-11-20T10:00:00.000Z" };
}

describe("CodingNow", () => {
  it("lists who's coding, with their language when they allow it", () => {
    render(<CodingNow count={2} users={[user("ada", "rust"), user("rook", null)]} />);
    const rows = screen.getAllByRole("listitem");

    expect(screen.getByRole("heading", { name: /Coding right now/ }).textContent).toContain("2");
    expect(within(rows[0] as HTMLElement).getByText("ada")).toBeDefined();
    expect(within(rows[0] as HTMLElement).getByText("Rust")).toBeDefined();
    expect(within(rows[1] as HTMLElement).getByText("rook")).toBeDefined();
    expect(within(rows[1] as HTMLElement).queryByText("Rust")).toBeNull();
  });

  it("shows eight and counts the rest", () => {
    const many = Array.from({ length: 12 }, (_, k) => user(`dev${k}`, null));
    render(<CodingNow count={30} users={many} />);

    expect(screen.getAllByRole("listitem")).toHaveLength(8);
    expect(screen.getByText("and 22 more")).toBeDefined();
  });

  it("says so when nobody is", () => {
    render(<CodingNow count={0} users={[]} />);

    expect(screen.getByText("Nobody's coding right now.")).toBeDefined();
    expect(within(screen.getByRole("heading")).getByText("0")).toBeDefined();
  });
});
