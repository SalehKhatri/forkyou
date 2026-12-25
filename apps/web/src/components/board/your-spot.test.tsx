// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SAMPLE_BOARD } from "@/lib/sample-board";
import { YourSpot } from "./your-spot";

beforeEach(() => {
  window.matchMedia = vi
    .fn()
    .mockReturnValue({ matches: true }) as unknown as typeof window.matchMedia;
});
afterEach(cleanup);

const YOU = { username: "you", avatarUrl: null };
/** No earlier ranks, so no movement. */
const STILL = SAMPLE_BOARD.map(({ previousRank: _, ...entry }) => entry);

describe("YourSpot", () => {
  it("shows your rank and time, with a link to your row", () => {
    render(<YourSpot entries={SAMPLE_BOARD} range="week" me={YOU} />);

    expect(screen.getByRole("heading", { name: "Your spot this week" })).toBeDefined();
    expect(screen.getByText("#12")).toBeDefined();
    expect(screen.getByText("9h 40m")).toBeDefined();
    expect(screen.getByRole("link", { name: "Jump to your row" }).getAttribute("href")).toBe("#me");
  });

  it("leaves your avatar out on a phone, so the words have the room", () => {
    const { container } = render(<YourSpot entries={SAMPLE_BOARD} range="week" me={YOU} />);

    // The first thing in the card's first column is the avatar's ring.
    const avatar = container.querySelector("[aria-labelledby='your-spot'] > div > span");

    expect(avatar?.className).toContain("hidden");
    expect(avatar?.className).toContain("sm:block");
  });

  it("shows the goals as progress bars, and who's behind you", () => {
    render(<YourSpot entries={STILL} range="day" me={YOU} />);

    expect(screen.getByText("Pass tove")).toBeDefined();
    expect(screen.getByText("1h 18m to go")).toBeDefined();
    expect(screen.getByText("Reach the top 10")).toBeDefined();
    expect(
      screen
        .getByRole("progressbar", { name: "Progress to pass tove" })
        .getAttribute("aria-valuenow"),
    ).toBe("88");
    expect(screen.getByText("ken at #13 is 38m behind you.")).toBeDefined();
    expect(screen.getByText("1h 18m to pass tove. That's one long afternoon.")).toBeDefined();
  });

  it("says how far you moved, and leaves naming who you passed to Ember", () => {
    render(<YourSpot entries={SAMPLE_BOARD} range="week" me={YOU} />);

    expect(screen.getByText("Up 2 places since yesterday.")).toBeDefined();
    expect(screen.getByText("You passed ken. You're #12 this week.")).toBeDefined();
    expect(screen.getAllByText(/You passed ken/)).toHaveLength(1);
  });

  it("shows no movement when the board doesn't say", () => {
    render(<YourSpot entries={STILL} range="week" me={YOU} />);

    expect(screen.queryByText(/since yesterday/)).toBeNull();
    expect(screen.queryByText(/You passed/)).toBeNull();
  });

  it("says so when you're top of the board", () => {
    render(
      <YourSpot entries={SAMPLE_BOARD} range="day" me={{ username: "ada", avatarUrl: null }} />,
    );

    expect(screen.getByText("Top of the board.")).toBeDefined();
    expect(screen.queryByRole("progressbar")).toBeNull();
  });

  it("offers to share your rank on this week's board", () => {
    render(<YourSpot entries={SAMPLE_BOARD} range="week" me={YOU} />);

    expect(screen.getByRole("button", { name: "Share your rank" })).toBeDefined();
  });

  it("doesn't offer the Rank card for the day or the month, since it's this week's rank", () => {
    render(<YourSpot entries={SAMPLE_BOARD} range="day" me={YOU} />);

    expect(screen.queryByRole("button", { name: "Share your rank" })).toBeNull();
  });

  it("says when you're not on the board", () => {
    render(
      <YourSpot entries={SAMPLE_BOARD} range="month" me={{ username: "lena", avatarUrl: null }} />,
    );

    expect(screen.getByRole("heading", { name: "Your spot this month" })).toBeDefined();
    expect(screen.getByText("Not on the board yet")).toBeDefined();
    expect(screen.getByText("Code a little and you're on it.")).toBeDefined();
    expect(screen.queryByRole("link", { name: "Jump to your row" })).toBeNull();
  });

  it("on the friends board, says your place among them and the friend to pass", () => {
    const friends = STILL.filter((e) => ["ada", "tove", "you", "ken"].includes(e.username)).map(
      (e, i) => ({ ...e, rank: i + 1 }),
    );

    render(<YourSpot entries={friends} range="week" me={YOU} board="friends" />);

    expect(screen.getByRole("heading", { name: "Among your friends this week" })).toBeDefined();
    expect(screen.getByText("3rd")).toBeDefined();
    expect(screen.getByText("of 4 ·")).toBeDefined();
    expect(screen.getByText("Pass tove")).toBeDefined();
    expect(screen.queryByText("Reach the top 10")).toBeNull();
    expect(screen.queryByRole("button", { name: "Share your rank" })).toBeNull();
  });

  it("says you're not on your friends board until you have time", () => {
    render(<YourSpot entries={[]} range="day" me={YOU} board="friends" />);

    expect(screen.getByText("Not on your friends board yet")).toBeDefined();
  });
});
