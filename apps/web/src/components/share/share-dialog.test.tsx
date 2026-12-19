// @vitest-environment jsdom
import type { LeaderboardEntry, StatsResponse } from "@forkyou/shared";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ShareDialog } from "./share-dialog";

const api = vi.hoisted(() => vi.fn());
vi.mock("@/lib/api.client", () => ({ api }));

const H = 3600;
const STATS: StatsResponse = {
  range: "7d",
  totalSeconds: 18 * H + 2 * 60,
  days: [110, 45, 20, 190, 372, 160, 185].map((m, i) => ({
    day: `2026-12-0${i + 1}`,
    seconds: m * 60,
  })),
  languages: [{ language: "typescript", seconds: 9 * H }],
  projects: [],
  heatmap: Array.from({ length: 7 }, () => Array<number>(24).fill(0)),
  streak: { current: 12, longest: 19 },
  highlights: {
    activeDays: 7,
    dailyAverageSeconds: 2 * H,
    bestDay: { day: "2026-12-05", seconds: 6 * H + 12 * 60 },
  },
  editors: [],
  lines: { added: 0, removed: 0 },
};
const ENTRY = { rank: 4, username: "demo", totalSeconds: STATS.totalSeconds } as LeaderboardEntry;

beforeEach(() => api.mockResolvedValue(STATS));
afterEach(() => {
  cleanup();
  api.mockReset();
});

async function openDialog(entry: LeaderboardEntry | null = ENTRY, initialCard?: "streak") {
  render(
    <ShareDialog
      entry={entry}
      initialCard={initialCard}
      trigger={<button type="button">Share</button>}
    />,
  );
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: "Share" }));
  });
  return screen.getByRole("dialog", { name: "Share your stats" });
}

const preview = (dialog: HTMLElement) =>
  within(dialog)
    .getByRole("img", { name: /^Preview/ })
    .getAttribute("src") ?? "";
const tz = encodeURIComponent(Intl.DateTimeFormat().resolvedOptions().timeZone);

describe("ShareDialog", () => {
  it("opens on This week, previewing the real card", async () => {
    const dialog = await openDialog();

    expect(preview(dialog)).toBe(
      `/share/card?card=week&size=square&style=scoreboard&who=1&langs=1&tz=${tz}`,
    );
    expect(within(dialog).getByRole("textbox", { name: "Caption" })).toHaveProperty(
      "value",
      "18h 02m of coding this week, #4 on ForkYou. forkyou.dev",
    );
  });

  it("redraws the preview and changes the caption as you pick", async () => {
    const dialog = await openDialog();

    fireEvent.click(within(dialog).getByRole("radio", { name: /Streak/ }));
    fireEvent.click(within(dialog).getByRole("button", { name: "Story" }));
    fireEvent.click(within(dialog).getByRole("button", { name: /^Ember/ }));
    fireEvent.click(within(dialog).getByRole("checkbox", { name: "Show my name and picture" }));

    expect(preview(dialog)).toBe(
      `/share/card?card=streak&size=story&style=ember&who=0&langs=1&tz=${tz}`,
    );
    expect(within(dialog).getByRole("textbox", { name: "Caption" })).toHaveProperty(
      "value",
      "12 days in a row in the editor. forkyou.dev",
    );
  });

  it("offers Rank only on the board, and says why not", async () => {
    const dialog = await openDialog(null);
    const rank = within(dialog).getByRole("radio", { name: /Rank/ }) as HTMLInputElement;

    expect(rank.disabled).toBe(true);
    expect(within(dialog).getByText("Get on this week's board")).toBeDefined();
  });

  it("asks for the year only when you pick Longest day, without its streak", async () => {
    const dialog = await openDialog();
    expect(api).toHaveBeenCalledTimes(1);

    await act(async () => {
      fireEvent.click(within(dialog).getByRole("radio", { name: /Longest day/ }));
    });

    expect(api).toHaveBeenLastCalledWith(`/v1/me/stats?range=365d&tz=${tz}&streak=false`);
  });

  it("fills the caption into the X, LinkedIn and Bluesky links", async () => {
    const dialog = await openDialog();

    fireEvent.change(within(dialog).getByRole("textbox", { name: "Caption" }), {
      target: { value: "Big week." },
    });

    expect(within(dialog).getByRole("link", { name: "X" }).getAttribute("href")).toBe(
      "https://x.com/intent/post?text=Big%20week.",
    );
  });

  it("only offers copying where the browser can copy images", async () => {
    const dialog = await openDialog();

    expect(within(dialog).queryByRole("button", { name: "Copy image" })).toBeNull();
    expect(within(dialog).getByRole("button", { name: "Download PNG" })).toBeDefined();
  });

  it("says so when your stats don't load", async () => {
    api.mockRejectedValue(new Error("The API is unreachable."));
    const dialog = await openDialog();

    expect(within(dialog).getByRole("alert").textContent).toBe(
      "Your stats didn't load: The API is unreachable.",
    );
  });
});
