import { writeFileSync } from "node:fs";
import type { LeaderboardEntry, MeResponse, StatsResponse } from "@forkyou/shared";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { CARD_KINDS, CARD_SIZES, CARD_STYLES } from "@/lib/share-cards";

vi.mock("server-only", () => ({}));
const api = vi.hoisted(() => ({ getMe: vi.fn(), getMyStats: vi.fn(), getLeaderboard: vi.fn() }));
vi.mock("@/lib/api.server", () => api);

const { GET } = await import("./route");

const H = 3600;
const ME = {
  username: "demo",
  avatarUrl: null,
  leaderboardHidden: false,
} as MeResponse;

const STATS: StatsResponse = {
  range: "7d",
  totalSeconds: 18 * H + 2 * 60,
  days: [110, 45, 20, 190, 372, 160, 185].map((m, i) => ({
    day: `2026-12-0${i + 1}`,
    seconds: m * 60,
  })),
  languages: [
    { language: "typescript", seconds: 9 * H },
    { language: "rust", seconds: 5 * H },
    { language: "go", seconds: 3 * H },
  ],
  projects: [{ project: "secret-client-app", seconds: 10 * H }],
  heatmap: Array.from({ length: 7 }, () => Array<number>(24).fill(0)),
  streak: { current: 12, longest: 19 },
  highlights: {
    activeDays: 7,
    dailyAverageSeconds: 2 * H + 34 * 60,
    bestDay: { day: "2026-12-05", seconds: 6 * H + 12 * 60 },
  },
  editors: [],
  lines: { added: 0, removed: 0 },
};

const ENTRY = { rank: 4, username: "demo", totalSeconds: STATS.totalSeconds } as LeaderboardEntry;

const card = (query: string) => GET(new Request(`http://localhost/share/card?${query}`));

/** Width and height from a PNG's IHDR chunk. */
function pngSize(bytes: Uint8Array) {
  const view = new DataView(bytes.buffer, bytes.byteOffset);
  return { width: view.getUint32(16), height: view.getUint32(20) };
}

beforeEach(() => {
  api.getMe.mockResolvedValue(ME);
  api.getMyStats.mockResolvedValue(STATS);
  api.getLeaderboard.mockResolvedValue({ range: "week", entries: [ENTRY] });
});

describe("GET /share/card", () => {
  // Every card, at every size, in every style: 36 images. SHARE_CARDS_OUT=<dir> saves them to
  // look at.
  for (const kind of CARD_KINDS) {
    for (const size of Object.keys(CARD_SIZES) as (keyof typeof CARD_SIZES)[]) {
      for (const style of CARD_STYLES) {
        it(`draws ${kind}, ${size}, ${style} as a ${CARD_SIZES[size].width} × ${CARD_SIZES[size].height} PNG`, async () => {
          const res = await card(`card=${kind}&size=${size}&style=${style}&tz=UTC`);
          const bytes = new Uint8Array(await res.arrayBuffer());

          expect(res.status).toBe(200);
          expect(res.headers.get("content-type")).toBe("image/png");
          expect(pngSize(bytes)).toEqual(CARD_SIZES[size]);
          if (process.env.SHARE_CARDS_OUT) {
            writeFileSync(`${process.env.SHARE_CARDS_OUT}/${kind}-${size}-${style}.png`, bytes);
          }
        }, 20_000);
      }
    }
  }

  it("asks for the stats in the browser's time zone", async () => {
    await card("card=week&tz=Asia/Kolkata");

    expect(api.getMyStats).toHaveBeenCalledWith("7d", "Asia/Kolkata");
  });

  it("refuses the Rank card off the board, or while hidden by staff", async () => {
    api.getLeaderboard.mockResolvedValue({ range: "week", entries: [] });
    expect((await card("card=rank")).status).toBe(404);

    api.getLeaderboard.mockResolvedValue({ range: "week", entries: [ENTRY] });
    api.getMe.mockResolvedValue({ ...ME, leaderboardHidden: true });
    expect((await card("card=rank")).status).toBe(404);
  });

  it("needs a signed-in user", async () => {
    api.getMe.mockResolvedValue(null);

    const res = await card("card=week");

    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({
      error: { code: "unauthorized", message: "Sign in to make a card" },
    });
  });

  it("rejects an unknown card, size, style or time zone", async () => {
    for (const query of ["card=wrapped", "size=poster", "style=neon", "tz=Mars/Base"]) {
      expect((await card(query)).status).toBe(400);
    }
  });

  it("is only ever cached by the user's own browser", async () => {
    const res = await card("card=week");

    expect(res.headers.get("cache-control")).toBe("private, max-age=60");
  });
});
