// @vitest-environment jsdom
import type { LeaderboardEntry } from "@forkyou/shared";
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { TopOfTheBoard, YourFriends } from "./your-friends";

afterEach(cleanup);

const row = (rank: number, username: string, minutes: number): LeaderboardEntry => ({
  rank,
  username,
  avatarUrl: null,
  totalSeconds: minutes * 60,
  topLanguage: null,
  online: false,
  style: "plain",
  title: null,
  badges: [],
});
const props = { you: "demo", range: "week", windowLabel: "last 24 hours" } as const;

describe("YourFriends", () => {
  it("lists the top of your friends board with rank and time, you included", () => {
    render(
      <YourFriends entries={[row(1, "ada", 300), row(2, "demo", 222)]} count={1} {...props} />,
    );
    const [first, second] = screen.getAllByRole("listitem") as HTMLElement[];

    expect(within(first as HTMLElement).getByText("ada")).toBeDefined();
    expect(within(first as HTMLElement).getByText("5h 0m")).toBeDefined();
    expect(second?.textContent).toContain("demo (you)");
    expect(within(second as HTMLElement).getByText("3h 42m")).toBeDefined();
  });

  it("shows a friend's display name with their username, never alone", () => {
    render(
      <YourFriends
        entries={[{ ...row(1, "ada", 300), displayName: "Ada Lovelace" }, row(2, "demo", 222)]}
        count={1}
        {...props}
      />,
    );
    const [first] = screen.getAllByRole("listitem") as HTMLElement[];

    expect(
      within(first as HTMLElement).getByText("Ada Lovelace", { selector: "bdi" }),
    ).toBeDefined();
    expect(within(first as HTMLElement).getByText("@ada")).toBeDefined();
  });

  it("shows the first five and links the rest to the Friends tab", () => {
    const entries = ["a", "b", "c", "d", "e", "f", "g"].map((u, i) => row(i + 1, u, 100 - i));

    render(<YourFriends entries={entries} count={7} {...props} />);

    expect(screen.getAllByRole("listitem")).toHaveLength(5);
    expect(screen.getByRole("heading", { name: /^Your friends\s*top 5$/ })).toBeDefined();
    expect(
      screen.getByRole("link", { name: "and 2 more on the Friends tab" }).getAttribute("href"),
    ).toBe("/leaderboard?range=week&board=friends");
  });

  it("invites you to add friends when you have none", () => {
    render(<YourFriends entries={[]} count={0} {...props} />);

    expect(screen.getByText("No friends yet. Race the people you know.")).toBeDefined();
    expect(screen.getByRole("link", { name: "Add friends" }).getAttribute("href")).toBe("/friends");
  });

  it("says nobody's coded yet when your friends have no time in the window", () => {
    render(<YourFriends entries={[]} count={4} {...props} />);

    expect(screen.getByText("Nobody's coded in the last 24 hours yet.")).toBeDefined();
  });

  it("lists your friends' times when your friend count couldn't load", () => {
    render(<YourFriends entries={[row(1, "ada", 300)]} count={null} {...props} />);

    expect(screen.queryByText("No friends yet. Race the people you know.")).toBeNull();
    expect(screen.getByText("ada")).toBeDefined();
  });
});

describe("TopOfTheBoard", () => {
  it("shows the top five of the public board and links the rest to the Everyone tab", () => {
    const entries = ["a", "b", "c", "d", "e", "demo"].map((u, i) => row(i + 1, u, 100 - i));

    render(<TopOfTheBoard entries={entries} {...props} />);

    expect(screen.getAllByRole("listitem")).toHaveLength(5);
    expect(
      screen.getByRole("link", { name: "and 1 more on the Everyone tab" }).getAttribute("href"),
    ).toBe("/leaderboard?range=week");
    expect(screen.queryByRole("link", { name: "Add friends" })).toBeNull();
    // Only the friends card says "top 5": this list stops at 100 people anyway.
    expect(screen.queryByText("top 5")).toBeNull();
  });
});
