// @vitest-environment jsdom
import type { BadgeId, LeaderboardEntry, MeResponse } from "@forkyou/shared";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { YourRow } from "./your-row";

const api = vi.hoisted(() => vi.fn());
vi.mock("@/lib/api.client", () => ({ api }));

afterEach(() => {
  cleanup();
  api.mockReset();
});

const ME = {
  username: "demo",
  displayName: null,
  avatarUrl: null,
  showMomentBadges: false,
  presenceLanguage: null,
  row: { style: "plain" as const, title: null, pinnedBadges: [] as BadgeId[] },
};

function entry(rank: number, username: string): LeaderboardEntry {
  return {
    rank,
    username,
    avatarUrl: null,
    totalSeconds: (20 - rank) * 3600,
    topLanguage: null,
    online: false,
    style: "plain",
    title: null,
    badges: [],
  };
}
const BOARD = ["ada", "linus", "grace", "demo", "rook"].map((n, i) => entry(i + 1, n));
const TIERS = new Map<BadgeId, number>([
  ["kindling", 1],
  ["seedling", 1],
  ["night-owl", 1],
]);

const renderRow = (tiers: ReadonlyMap<BadgeId, number> | null = TIERS) =>
  render(<YourRow me={ME} entry={BOARD[3] ?? null} board={BOARD} tiers={tiers} />);

/** A choice in one part of the editor: "Row style", "Title" or "Pinned badges · 0 of 3". */
const choice = (group: RegExp, name: RegExp | string) =>
  within(screen.getByRole("group", { name: group })).getByRole("button", {
    name,
  }) as HTMLButtonElement;
const style = (name: string) => choice(/^Row style$/, new RegExp(`^${name}`));

const open = () => fireEvent.click(screen.getByRole("button", { name: "Customise your row" }));
const preview = () => screen.getByRole("list", { name: "Preview of your row" });
/** Your row's style in the preview: the row with the "YOU" tag. */
const yourPreviewStyle = () =>
  within(preview())
    .getByText("YOU")
    .closest("li")
    ?.querySelector("[data-style]")
    ?.getAttribute("data-style");

describe("YourRow", () => {
  it("shows your row as everyone sees it, and says what it is", () => {
    renderRow();

    expect(screen.getByRole("heading", { name: "Your row on the board" })).toBeDefined();
    expect(
      screen.getByText("This is how everyone sees you on the leaderboard: the plain row, for now."),
    ).toBeDefined();
  });

  it("shows your display name on your row off the board, beside your username", () => {
    render(
      <YourRow me={{ ...ME, displayName: "Demo D" }} entry={null} board={BOARD} tiers={TIERS} />,
    );

    expect(screen.getByText("Demo D", { selector: "bdi" })).toBeDefined();
    expect(screen.getAllByText("@demo").length).toBeGreaterThan(0);
  });

  it("waits for your badges before you can customise", () => {
    renderRow(null);

    expect(
      (screen.getByRole("button", { name: "Customise your row" }) as HTMLButtonElement).disabled,
    ).toBe(true);
  });

  it("previews your choice live among the people around you", () => {
    renderRow();
    open();

    expect(screen.getByRole("dialog", { name: "Make your row yours" })).toBeDefined();
    fireEvent.click(style("Ember"));

    expect(yourPreviewStyle()).toBe("ember");
    expect(style("Ember").getAttribute("aria-pressed")).toBe("true");
  });

  it("locks what you haven't earned, and moment choices while they're hidden", () => {
    renderRow();
    open();
    const dialog = screen.getByRole("dialog");

    const gold = style("Gold");
    const night = style("Night");
    const owlPin = within(dialog).getByRole("button", {
      name: /^Night owl.*locked: Show your moment badges to pin it$/,
    }) as HTMLButtonElement;

    expect(gold.disabled).toBe(true);
    expect(gold.textContent).toContain("Earn Top 10");
    expect(night.disabled).toBe(true);
    expect(owlPin.disabled).toBe(true);
  });

  it("saves your row, closes, and shows it", async () => {
    const saved: MeResponse["row"] = {
      style: "ember",
      title: "streak-keeper",
      pinnedBadges: ["kindling"],
    };
    api.mockResolvedValueOnce({ row: saved });
    renderRow();
    open();
    const dialog = screen.getByRole("dialog");
    fireEvent.click(style("Ember"));
    fireEvent.click(within(dialog).getByRole("button", { name: "Streak keeper" }));
    fireEvent.click(within(dialog).getByRole("button", { name: "Kindling" }));

    await act(async () => {
      fireEvent.click(within(dialog).getByRole("button", { name: "Save your row" }));
    });

    expect(api).toHaveBeenCalledWith("/v1/me/row", {
      method: "PATCH",
      body: JSON.stringify(saved),
    });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(
      screen.getByText(
        "This is how everyone sees you on the leaderboard: the Ember style (unlocked by Kindling), the title “Streak keeper” and one pinned badge.",
      ),
    ).toBeDefined();
  });

  it("lets you unpin a moment badge pinned before you hid them, and says it's hidden", () => {
    const tiers = new Map<BadgeId, number>([
      ["marathon", 1],
      ["spark", 1],
    ]);
    const me = { ...ME, row: { ...ME.row, pinnedBadges: ["marathon" as BadgeId] } };
    render(<YourRow me={me} entry={BOARD[3] ?? null} board={BOARD} tiers={tiers} />);
    open();
    const dialog = screen.getByRole("dialog");
    const marathon = choice(/^Pinned badges/, "Marathon");

    expect(marathon.getAttribute("aria-pressed")).toBe("true");
    expect((marathon as HTMLButtonElement).disabled).toBe(false);
    expect(
      within(dialog).getByText(
        "Marathon stays pinned, but no one sees it while your moment badges are hidden.",
      ),
    ).toBeDefined();

    fireEvent.click(marathon);

    expect(marathon.getAttribute("aria-pressed")).toBe("false");
    expect(within(dialog).getByText("Pinned badges · 0 of 3")).toBeDefined();
  });

  it("keeps the editor open and says why when saving fails", async () => {
    api.mockRejectedValueOnce(new Error("Earn Top 10 to use the Gold style"));
    renderRow();
    open();

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Save your row" }));
    });

    expect(screen.getByRole("dialog")).toBeDefined();
    expect(screen.getByRole("alert").textContent).toBe("Earn Top 10 to use the Gold style");
  });
});
