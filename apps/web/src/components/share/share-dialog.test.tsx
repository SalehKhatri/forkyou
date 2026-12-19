// @vitest-environment jsdom
import type { LeaderboardEntry, StatsResponse } from "@forkyou/shared";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cardChoices } from "@/lib/share-cards";
import { ShareDialog } from "./share-dialog";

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

/** The year's longest day is longer than the week's, so its caption differs. */
const YEAR = {
  ...STATS,
  range: "365d" as const,
  highlights: { ...STATS.highlights, bestDay: { day: "2026-03-14", seconds: 9 * H } },
};

/**
 * `/share/card/options`, answered as the route would for these stats and this board entry: with
 * `year=1`, from the year too.
 */
function stubOptions(entry: LeaderboardEntry | null) {
  const fetch = vi.fn(async (url: string) =>
    Response.json({
      cards: cardChoices({ week: STATS, entry, year: url.includes("year=1") ? YEAR : undefined }),
    }),
  );
  vi.stubGlobal("fetch", fetch);
  return fetch;
}

let options: ReturnType<typeof stubOptions>;
beforeEach(() => {
  options = stubOptions(ENTRY);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

async function openDialog(initialCard?: "streak") {
  render(<ShareDialog initialCard={initialCard} trigger={<button type="button">Share</button>} />);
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
    stubOptions(null);
    const dialog = await openDialog();
    const rank = within(dialog).getByRole("radio", { name: /Rank/ }) as HTMLInputElement;

    expect(rank.disabled).toBe(true);
    expect(within(dialog).getByText("Get on this week's board")).toBeDefined();
  });

  it("asks the card route what it can draw, and for the year only when you pick Longest day", async () => {
    const dialog = await openDialog();
    expect(options).toHaveBeenCalledTimes(1);
    expect(options).toHaveBeenLastCalledWith(`/share/card/options?tz=${tz}`);

    await act(async () => {
      fireEvent.click(within(dialog).getByRole("radio", { name: /Longest day/ }));
    });

    expect(options).toHaveBeenCalledTimes(2);
    expect(options).toHaveBeenLastCalledWith(`/share/card/options?tz=${tz}&year=1`);
    expect(within(dialog).getByRole("textbox", { name: "Caption" })).toHaveProperty(
      "value",
      "9h 00m in the editor on Saturday, my longest day this year. forkyou.dev",
    );

    fireEvent.click(within(dialog).getByRole("radio", { name: /This week/ }));
    await act(async () => {
      fireEvent.click(within(dialog).getByRole("radio", { name: /Longest day/ }));
    });

    expect(options).toHaveBeenCalledTimes(2);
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
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        Response.json(
          { error: { code: "unavailable", message: "The API is unreachable." } },
          { status: 502 },
        ),
      ),
    );
    const dialog = await openDialog();

    expect(within(dialog).getByRole("alert").textContent).toBe(
      "Your stats didn't load: The API is unreachable.",
    );
  });
});
