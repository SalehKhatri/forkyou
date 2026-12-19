import type { LeaderboardEntry, MeResponse, StatsResponse } from "@forkyou/shared";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const api = vi.hoisted(() => ({ getMe: vi.fn(), getMyStats: vi.fn(), getLeaderboard: vi.fn() }));
vi.mock("@/lib/api.server", () => api);

const options = await import("./route");
const image = await import("../route");

const H = 3600;
const ME = { username: "demo", avatarUrl: null, leaderboardHidden: false } as MeResponse;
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
  streak: { current: 0, longest: 19 },
  highlights: {
    activeDays: 7,
    dailyAverageSeconds: 2 * H,
    bestDay: { day: "2026-12-05", seconds: 6 * H + 12 * 60 },
  },
  editors: [],
  lines: { added: 0, removed: 0 },
};
const ENTRY = { rank: 4, username: "demo", totalSeconds: STATS.totalSeconds } as LeaderboardEntry;

const ask = (query: string) =>
  options.GET(new Request(`http://localhost/share/card/options?${query}`));

beforeEach(() => {
  api.getMe.mockReset().mockResolvedValue(ME);
  api.getMyStats.mockReset().mockResolvedValue(STATS);
  api.getLeaderboard.mockReset().mockResolvedValue({ range: "week", entries: [ENTRY] });
});

describe("GET /share/card/options", () => {
  it("lists every card, whether you can make it now, and its caption", async () => {
    const res = await ask("tz=UTC");

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      cards: [
        {
          kind: "week",
          available: true,
          caption: "18h 02m of coding this week, #4 on ForkYou. forkyou.dev",
        },
        {
          kind: "rank",
          available: true,
          caption: "#4 on the ForkYou board this week. forkyou.dev",
        },
        { kind: "streak", available: false, caption: null },
        {
          kind: "best",
          available: true,
          caption: "6h 12m in the editor on Saturday, my longest day this year. forkyou.dev",
        },
      ],
    });
  });

  it("reads the year only when asked, without its streak", async () => {
    await ask("tz=Asia/Kolkata");
    expect(api.getMyStats.mock.calls).toEqual([["7d", "Asia/Kolkata"]]);

    api.getMyStats.mockClear();
    await ask("tz=Asia/Kolkata&year=1");
    expect(api.getMyStats.mock.calls).toEqual([
      ["7d", "Asia/Kolkata"],
      ["365d", "Asia/Kolkata", { streak: false }],
    ]);
  });

  // The edge in #122: the dialog greyed out Rank while the image drew it, or the other way round.
  it("agrees with the image on Rank, on the board, off it and hidden by staff", async () => {
    const cases = [
      { me: ME, entries: [ENTRY] },
      { me: ME, entries: [] },
      { me: { ...ME, leaderboardHidden: true }, entries: [ENTRY] },
    ];
    const answers = [];
    for (const { me, entries } of cases) {
      api.getMe.mockResolvedValue(me);
      api.getLeaderboard.mockResolvedValue({ range: "week", entries });
      const offered = (
        (await (await ask("tz=UTC")).json()) as {
          cards: { kind: string; available: boolean }[];
        }
      ).cards.find((c) => c.kind === "rank")?.available;
      const drawn = (await image.GET(new Request("http://localhost/share/card?card=rank&tz=UTC")))
        .status;
      answers.push({ offered, drawn });
    }

    expect(answers).toEqual([
      { offered: true, drawn: 200 },
      { offered: false, drawn: 404 },
      { offered: false, drawn: 404 },
    ]);
  }, 20_000);

  it("needs a signed-in user", async () => {
    api.getMe.mockResolvedValue(null);

    const res = await ask("tz=UTC");

    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({
      error: { code: "unauthorized", message: "Sign in to make a card" },
    });
  });

  it("refuses a time zone the browser can't name, and reads UTC without one", async () => {
    const bad = await ask("tz=Mars/Base");
    expect(bad.status).toBe(400);
    expect(await bad.json()).toEqual({
      error: { code: "invalid_request", message: "Unknown time zone" },
    });

    expect((await ask("")).status).toBe(200);
    expect(api.getMyStats).toHaveBeenCalledWith("7d", "UTC");
  });

  it("says so when the stats don't load", async () => {
    api.getMyStats.mockResolvedValue(null);

    const res = await ask("tz=UTC");

    expect(res.status).toBe(502);
    expect(await res.json()).toEqual({
      error: { code: "unavailable", message: "Your stats didn't load" },
    });
  });

  it("is never stored anywhere", async () => {
    expect((await ask("tz=UTC")).headers.get("cache-control")).toBe("private, no-store");
  });
});
