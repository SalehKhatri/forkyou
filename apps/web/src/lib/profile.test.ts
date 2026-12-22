import type { LeaderboardEntry, StatsResponse } from "@forkyou/shared";
import { describe, expect, it } from "vitest";
import type { Movement } from "./board";
import {
  editorName,
  findRank,
  headerLines,
  moreLanguages,
  type Rank,
  showing,
  tileNotes,
} from "./profile";

const H = 3600;
const M = 60;

function entry(rank: number, username: string, totalSeconds: number): LeaderboardEntry {
  return {
    rank,
    username,
    avatarUrl: null,
    totalSeconds,
    topLanguage: null,
    online: false,
    style: "plain",
    title: null,
    badges: [],
  };
}

function stats(overrides: Partial<StatsResponse> = {}): StatsResponse {
  return {
    range: "7d",
    totalSeconds: 18 * H + 49 * M,
    days: [
      { day: "2026-11-14", seconds: 2 * H },
      { day: "2026-11-15", seconds: 3 * H },
      { day: "2026-11-16", seconds: 2 * H },
      { day: "2026-11-17", seconds: 3 * H },
      { day: "2026-11-18", seconds: 2 * H },
      { day: "2026-11-19", seconds: 6 * H + 12 * M },
      { day: "2026-11-20", seconds: 2 * H + 14 * M },
    ],
    languages: [
      { language: "typescript", seconds: 9 * H + 59 * M },
      { language: "rust", seconds: 4 * H + 40 * M },
    ],
    projects: [],
    heatmap: Array.from({ length: 7 }, () => Array<number>(24).fill(0)),
    streak: { current: 12, longest: 19 },
    highlights: {
      activeDays: 7,
      dailyAverageSeconds: 2 * H + 41 * M,
      bestDay: { day: "2026-11-19", seconds: 6 * H + 12 * M },
    },
    editors: [],
    lines: { added: 0, removed: 0 },
    ...overrides,
  };
}

const TWELFTH: Rank = {
  rank: 12,
  ahead: { username: "tove", gapSeconds: H + 18 * M },
  movement: null,
};

describe("findRank", () => {
  const board = [entry(1, "ada", 30 * H), entry(2, "linus", 20 * H), entry(3, "demo", 19 * H)];

  it("finds your place and the gap to the person above", () => {
    expect(findRank(board, "demo")).toEqual({
      rank: 3,
      ahead: { username: "linus", gapSeconds: H },
      movement: null,
    });
  });

  it("has nobody ahead at #1", () => {
    expect(findRank(board, "ada")).toEqual({ rank: 1, ahead: null, movement: null });
  });

  it("is null off the board", () => {
    expect(findRank(board, "grace")).toBeNull();
  });

  it("carries how you moved since yesterday (ADR 0023)", () => {
    const moved = board.map((e) => (e.username === "demo" ? { ...e, previousRank: 6 } : e));

    expect(findRank(moved, "demo")?.movement).toEqual({ kind: "up", places: 3 });
  });
});

describe("showing", () => {
  it("names the days in one month once", () => {
    expect(showing("7d", stats().days, "Asia/Kolkata")).toEqual({
      period: "the last 7 days",
      span: "Saturday 14 to Friday 20 November",
      timeZone: "Asia/Kolkata",
    });
  });

  it("names both months when the range crosses one", () => {
    const days = [{ day: "2026-10-22" }, { day: "2026-11-20" }];
    expect(showing("30d", days, "UTC").span).toBe("Thursday 22 October to Friday 20 November");
  });

  it("names both years when the range crosses one", () => {
    const days = [{ day: "2025-11-21" }, { day: "2026-11-20" }];
    expect(showing("365d", days, "UTC")).toEqual({
      period: "the last 365 days",
      span: "Friday 21 November 2025 to Friday 20 November 2026",
      timeZone: "UTC",
    });
  });
});

describe("tileNotes", () => {
  it("describes today, the range, the streak and the rank", () => {
    expect(tileNotes(stats(), TWELFTH, false)).toEqual({
      today: 2 * H + 14 * M,
      todayNote: "So far. Your daily average is 2h 41m.",
      totalNote: "Coded on all 7 days.",
      streakNote: "Your longest is 19.",
      rankNote: "1h 18m behind #11.",
    });
  });

  it("counts the days with any time", () => {
    const some = stats({ highlights: { activeDays: 5, dailyAverageSeconds: H, bestDay: null } });
    expect(tileNotes(some, TWELFTH, false).totalNote).toBe("Coded on 5 of 7 days.");
  });

  it("says when nothing has happened yet", () => {
    const empty = stats({
      totalSeconds: 0,
      days: [{ day: "2026-11-20", seconds: 0 }],
      streak: { current: 0, longest: 0 },
      highlights: { activeDays: 0, dailyAverageSeconds: 0, bestDay: null },
    });
    expect(tileNotes(empty, null, false)).toEqual({
      today: 0,
      todayNote: "Nothing yet today.",
      totalNote: "Nothing yet.",
      streakNote: "Code today to start one.",
      rankNote: "Not in the top 100 yet.",
    });
  });

  it("reminds of the average on a day without time yet", () => {
    const quiet = stats({ days: [{ day: "2026-11-20", seconds: 0 }] });
    expect(tileNotes(quiet, TWELFTH, false).todayNote).toBe(
      "Nothing yet today. Your daily average is 2h 41m.",
    );
  });

  it("calls a streak on its record the longest yet", () => {
    expect(tileNotes(stats({ streak: { current: 19, longest: 19 } }), null, false).streakNote).toBe(
      "Your longest yet.",
    );
  });

  it("explains the rank at the top and when hidden", () => {
    expect(tileNotes(stats(), { rank: 1, ahead: null, movement: null }, false).rankNote).toBe(
      "Top of the board.",
    );
    expect(tileNotes(stats(), null, true).rankNote).toBe("You're hidden from the board.");
  });

  it("starts the rank note with how far you moved, never naming anyone", () => {
    const ahead = { username: "tove", gapSeconds: 78 * 60 };
    const note = (movement: Movement) =>
      tileNotes(stats(), { rank: 12, ahead, movement }, false).rankNote;

    expect(note({ kind: "up", places: 3 })).toBe("Up 3 places since yesterday. 1h 18m behind #11.");
    expect(note({ kind: "down", places: 1 })).toBe(
      "Down 1 place since yesterday. 1h 18m behind #11.",
    );
    expect(note({ kind: "new" })).toBe("New on the board since yesterday. 1h 18m behind #11.");
  });
});

describe("headerLines", () => {
  it("talks about the streak, the best day, the rank and the top language", () => {
    expect(headerLines("ada", stats(), TWELFTH)).toEqual([
      { mood: "party", text: "12 days in a row, ada! 8 more and you beat your record." },
      { mood: "shades", text: "Thursday was your best day this week: 6h 12m. Show-off." },
      {
        mood: "focus",
        text: "1h 18m behind tove at #11. One good session and you pass them.",
      },
      {
        mood: "happy",
        text: "TypeScript is 53% of your time this week. Rust comes next.",
      },
    ]);
  });

  it("names the date of the best day over longer ranges", () => {
    const month = stats({ range: "30d" });
    expect(headerLines("ada", month, null)[1]?.text).toBe(
      "Thursday 19 November was your best day in the last 30 days: 6h 12m. Show-off.",
    );
  });

  it("cheers a record streak and the top spot", () => {
    const lines = headerLines("ada", stats({ streak: { current: 19, longest: 19 } }), {
      rank: 1,
      ahead: null,
      movement: null,
    });
    expect(lines[0]?.text).toBe("19 days in a row, ada! That's your record.");
    expect(lines[2]).toEqual({ mood: "shades", text: "#1 this week. Everyone's chasing you now." });
  });

  it("leaves out lines with no numbers behind them", () => {
    const lines = headerLines(
      "ada",
      stats({ streak: { current: 0, longest: 4 }, languages: [{ language: "go", seconds: H }] }),
      null,
    );
    expect(lines.map((l) => l.mood)).toEqual(["shades", "happy"]);
    expect(lines[1]?.text).toBe("Go is 5% of your time this week.");
  });

  it("waits for the first session", () => {
    const empty = stats({ totalSeconds: 0, streak: { current: 0, longest: 0 } });
    expect(headerLines("ada", empty, null)).toEqual([
      { mood: "sleep", text: "Nothing tracked yet. Connect your editor and I'll start counting." },
    ]);
  });
});

describe("moreLanguages", () => {
  const languages = [
    { language: "typescript", seconds: 10 * H },
    { language: "markdown", seconds: 45 * M },
    { language: "yaml", seconds: 20 * M },
    { language: "shellscript", seconds: 10 * M },
  ];

  it("sums the languages past the ones shown", () => {
    expect(moreLanguages(languages, 1)).toBe("+3 more: Markdown, YAML and Shell, 1h 15m together");
  });

  it("names a single extra language", () => {
    expect(moreLanguages(languages, 3)).toBe("+1 more: Shell, 10m");
  });

  it("is null with nothing more", () => {
    expect(moreLanguages(languages, 4)).toBeNull();
  });
});

describe("editorName", () => {
  it("names known editors and keeps unknown ids", () => {
    expect([editorName("vscode"), editorName("vim"), editorName("zed")]).toEqual([
      "VS Code",
      "Vim",
      "zed",
    ]);
  });
});
