import { describe, expect, it } from "vitest";
import { LIMITS } from "./constants.js";
import {
  friendEventDataSchema,
  leaderboardEntrySchema,
  meResponseSchema,
  presenceInputSchema,
  sessionBatchSchema,
  sessionInputSchema,
  signInReturnSchema,
  staffUserSearchSchema,
  statsResponseSchema,
} from "./schemas.js";

const valid = {
  id: "0b3f9b9e-6f43-4d6c-9a52-2f1d6f0c8a11",
  startedAt: "2026-11-16T10:00:00.000Z",
  durationSeconds: 120,
  language: "typescript",
  editor: "vscode",
};

describe("friendEventDataSchema", () => {
  it("reads who and their avatar, and an event from an older server without one", () => {
    expect(
      friendEventDataSchema.parse({ username: "ada", avatarUrl: "https://a.example/1" }),
    ).toEqual({ username: "ada", avatarUrl: "https://a.example/1" });
    expect(friendEventDataSchema.parse({ username: "ada" })).toEqual({
      username: "ada",
      avatarUrl: null,
    });
  });
});

describe("sessionInputSchema", () => {
  it("accepts a minimal session and defaults line counts", () => {
    const parsed = sessionInputSchema.parse(valid);
    expect(parsed.linesAdded).toBe(0);
    expect(parsed.linesRemoved).toBe(0);
  });

  it("rejects durations outside 1..maxSessionSeconds", () => {
    expect(sessionInputSchema.safeParse({ ...valid, durationSeconds: 0 }).success).toBe(false);
    expect(
      sessionInputSchema.safeParse({ ...valid, durationSeconds: LIMITS.maxSessionSeconds + 1 })
        .success,
    ).toBe(false);
  });

  it("requires a UUID id and an offset timestamp", () => {
    expect(sessionInputSchema.safeParse({ ...valid, id: "abc" }).success).toBe(false);
    expect(sessionInputSchema.safeParse({ ...valid, startedAt: "2026-11-16 10:00" }).success).toBe(
      false,
    );
  });

  it("rejects unknown editors", () => {
    expect(sessionInputSchema.safeParse({ ...valid, editor: "notepad" }).success).toBe(false);
  });
});

describe("sessionBatchSchema", () => {
  it("rejects empty and oversized batches", () => {
    expect(sessionBatchSchema.safeParse({ sessions: [] }).success).toBe(false);
    const big = Array.from({ length: LIMITS.maxSessionsPerBatch + 1 }, () => valid);
    expect(sessionBatchSchema.safeParse({ sessions: big }).success).toBe(false);
  });
});

describe("presenceInputSchema", () => {
  it("accepts an offline signal with no language", () => {
    expect(presenceInputSchema.parse({ online: false })).toEqual({ online: false });
  });
});

describe("meResponseSchema", () => {
  const me = {
    id: "8f9a3c1e-2b4d-4e6f-8a1b-3c5d7e9f0a2b",
    username: "ada",
    name: null,
    avatarUrl: null,
    showPresence: true,
    showLanguage: true,
    createdAt: "2026-11-16T10:00:00.000Z",
  };

  it("accepts responses from servers that predate the moderation fields", () => {
    expect(meResponseSchema.parse(me)).toMatchObject({
      leaderboardHidden: false,
      leaderboardHiddenReason: null,
    });
  });

  it("treats a missing staffRole as not staff, for servers that predate staff roles", () => {
    expect(meResponseSchema.parse(me).staffRole).toBeNull();
  });

  it("rejects an unknown staff role", () => {
    expect(meResponseSchema.safeParse({ ...me, staffRole: "owner" }).success).toBe(false);
  });

  it("keeps leaderboardHidden when the server sends it", () => {
    expect(meResponseSchema.parse({ ...me, leaderboardHidden: true }).leaderboardHidden).toBe(true);
  });
});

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

describe("staffUserSearchSchema", () => {
  it("defaults to no query and 20 results", () => {
    expect(staffUserSearchSchema.parse({})).toEqual({ q: "", limit: 20 });
  });

  it("trims the query and reads the limit from a query string", () => {
    expect(staffUserSearchSchema.parse({ q: "  rook ", limit: "5" })).toEqual({
      q: "rook",
      limit: 5,
    });
  });

  it("refuses limits outside 1 to 50 and names longer than GitHub allows", () => {
    expect(staffUserSearchSchema.safeParse({ limit: "0" }).success).toBe(false);
    expect(staffUserSearchSchema.safeParse({ limit: "51" }).success).toBe(false);
    expect(staffUserSearchSchema.safeParse({ q: "x".repeat(40) }).success).toBe(false);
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

describe("signInReturnSchema", () => {
  const ok = (next: string) => signInReturnSchema.safeParse(next).success;

  it("allows a friend link's page, a profile and the friends board", () => {
    expect(ok(`/f/${"a".repeat(43)}`)).toBe(true);
    expect(ok("/u/ada")).toBe(true);
    expect(ok("/leaderboard?range=week&board=friends")).toBe(true);
  });

  it("allows the leaderboard only as the friends board, with a known window", () => {
    expect(ok("/leaderboard")).toBe(false);
    expect(ok("/leaderboard?range=year&board=friends")).toBe(false);
    expect(ok("/leaderboard?range=week&board=friends&x=//example.com")).toBe(false);
  });

  it("refuses anything that could leave the site or reach another page", () => {
    expect(ok("//example.com")).toBe(false);
    expect(ok("https://example.com/u/ada")).toBe(false);
    expect(ok("/\\example.com")).toBe(false);
    expect(ok("/u/ada/../../admin")).toBe(false);
    expect(ok("/u/ada?x=1")).toBe(false);
    expect(ok("/dashboard")).toBe(false);
    expect(ok("/f/short")).toBe(false);
  });
});
