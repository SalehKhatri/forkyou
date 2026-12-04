// @vitest-environment jsdom
import type { StatsResponse } from "@forkyou/shared";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Profile } from "./profile";

const { api } = vi.hoisted(() => ({ api: vi.fn() }));
vi.mock("@/lib/api.client", () => ({ api }));

const H = 3600;

function stats(range: StatsResponse["range"], seconds: number): StatsResponse {
  return {
    range,
    totalSeconds: seconds * 2,
    days: [
      { day: "2026-11-19", seconds },
      { day: "2026-11-20", seconds },
    ],
    languages: [{ language: "typescript", seconds: seconds * 2 }],
    projects: [{ project: "forkyou", seconds: seconds * 2 }],
    heatmap: Array.from({ length: 7 }, () => Array<number>(24).fill(0)),
    streak: { current: 2, longest: 5 },
    highlights: {
      activeDays: 2,
      dailyAverageSeconds: seconds,
      bestDay: { day: "2026-11-19", seconds },
    },
    editors: [{ editor: "vscode", seconds: seconds * 2 }],
    lines: { added: 1840, removed: 620 },
  };
}

const ME = {
  username: "ada",
  name: null,
  avatarUrl: null,
  createdAt: "2026-11-02T09:00:00.000Z",
  leaderboardHidden: false,
};
const RANK = { rank: 12, ahead: { username: "tove", gapSeconds: H + 18 * 60 } };

beforeEach(() => {
  window.matchMedia = vi
    .fn()
    .mockReturnValue({ matches: true }) as unknown as typeof window.matchMedia;
  api.mockReset();
  api.mockImplementation((path: string) =>
    Promise.resolve(path.includes("range=30d") ? stats("30d", 3 * H) : stats("7d", H)),
  );
});
afterEach(cleanup);

describe("Profile", () => {
  it("shows who you are straight away, and your stats once loaded", async () => {
    render(<Profile me={ME} rank={RANK} />);

    expect(screen.getByRole("heading", { level: 1, name: "ada" })).toBeDefined();
    expect(screen.getByText("#12 this week")).toBeDefined();
    expect(screen.getByText("Coding since 2 Nov 2026")).toBeDefined();

    expect(await screen.findByText("Coded on all 2 days.")).toBeDefined();
    expect(screen.getByText("1h 18m behind #11.")).toBeDefined();
    expect(
      screen.getByText("2 days in a row, ada! 4 more and you beat your record."),
    ).toBeDefined();
    expect(screen.getByRole("region", { name: "Day by day" })).toBeDefined();
    expect(screen.getByText("+1,840")).toBeDefined();
  });

  it("asks for the stats in the browser's time zone", async () => {
    render(<Profile me={ME} rank={RANK} />);
    await screen.findByText("Coded on all 2 days.");

    const tz = encodeURIComponent(Intl.DateTimeFormat().resolvedOptions().timeZone);
    expect(api).toHaveBeenCalledWith(`/v1/me/stats?range=7d&tz=${tz}`);
  });

  it("loads another range from the tabs, and keeps the ones it has", async () => {
    render(<Profile me={ME} rank={RANK} />);
    await screen.findByText("Coded on all 2 days.");

    fireEvent.mouseDown(screen.getByRole("tab", { name: "30 days" }), { button: 0 });

    expect(await screen.findByText("Last 30 days")).toBeDefined();
    await waitFor(() => expect(screen.getAllByText("6h 0m").length).toBeGreaterThan(0));

    fireEvent.mouseDown(screen.getByRole("tab", { name: "7 days" }), { button: 0 });

    expect(await screen.findByText("Last 7 days")).toBeDefined();
    expect(api).toHaveBeenCalledTimes(2);
  });

  it("says when you're not on the board", async () => {
    render(<Profile me={ME} rank={null} />);

    expect(await screen.findByText("Not in the top 100 yet.")).toBeDefined();
    expect(screen.queryByText(/^#\d+ this week$/)).toBeNull();
  });

  it("says when the stats didn't load", async () => {
    api.mockRejectedValue(new Error("The API is unreachable."));
    render(<Profile me={ME} rank={RANK} />);

    expect((await screen.findByRole("alert")).textContent).toBe(
      "Your stats didn't load: The API is unreachable.",
    );
  });
});
