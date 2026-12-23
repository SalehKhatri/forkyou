import { describe, expect, it } from "vitest";
import { leaderboardEntrySchema, statsResponseSchema } from "./stats.js";

describe("statsResponseSchema", () => {
  it("fills in the fields added after 2.0 when an older server leaves them out", () => {
    const parsed = statsResponseSchema.parse({
      range: "7d",
      totalSeconds: 0,
      days: [],
      languages: [],
      projects: [],
    });

    expect(parsed.heatmap).toHaveLength(7);
    expect(parsed.heatmap[6]).toEqual(Array(24).fill(0));
    expect(parsed.streak).toEqual({ current: 0, longest: 0 });
    expect(parsed.highlights).toEqual({ activeDays: 0, dailyAverageSeconds: 0, bestDay: null });
    expect(parsed.editors).toEqual([]);
    expect(parsed.lines).toEqual({ added: 0, removed: 0 });
  });

  it("rejects a heatmap that isn't 7 days of 24 hours", () => {
    const base = { range: "7d", totalSeconds: 0, days: [], languages: [], projects: [] };
    const short = Array.from({ length: 7 }, () => Array(23).fill(0));

    expect(statsResponseSchema.safeParse({ ...base, heatmap: short }).success).toBe(false);
  });
});

describe("leaderboardEntrySchema: previousRank (ADR 0023)", () => {
  const entry = {
    rank: 3,
    username: "ada",
    avatarUrl: null,
    totalSeconds: 3600,
    topLanguage: null,
    online: false,
  };

  it("keeps a number and null apart, and leaves a missing one missing", () => {
    expect(leaderboardEntrySchema.parse({ ...entry, previousRank: 140 }).previousRank).toBe(140);
    expect(leaderboardEntrySchema.parse({ ...entry, previousRank: null }).previousRank).toBeNull();
    expect("previousRank" in leaderboardEntrySchema.parse(entry)).toBe(false);
  });

  it("rejects a rank below 1", () => {
    expect(leaderboardEntrySchema.safeParse({ ...entry, previousRank: 0 }).success).toBe(false);
  });
});
