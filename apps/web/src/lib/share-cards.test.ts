import type { LeaderboardEntry, StatsResponse } from "@forkyou/shared";
import { describe, expect, it } from "vitest";
import {
  availableCards,
  CARD_KINDS,
  type CardInput,
  captionLinks,
  cardChoices,
  cardChoicesUrl,
  cardContent,
  cardFileName,
  cardTime,
  cardUrl,
  lit,
  mayBeLongestDay,
  shareNudge,
} from "./share-cards";

const H = 3600;
const M = 60;

/** demo's week: Friday 27 Nov to today, Thursday 3 Dec. */
function week(overrides: Partial<StatsResponse> = {}): StatsResponse {
  const days = [110, 45, 20, 190, 372, 160, 185].map((minutes, i) => ({
    day: `2026-${i < 4 ? "11" : "12"}-${String(i < 4 ? 27 + i : i - 3).padStart(2, "0")}`,
    seconds: minutes * M,
  }));
  return {
    range: "7d",
    totalSeconds: 18 * H + 2 * M,
    days,
    languages: [
      { language: "typescript", seconds: 9 * H },
      { language: "rust", seconds: 5 * H },
      { language: "go", seconds: 3 * H },
      { language: "python", seconds: H },
    ],
    projects: [{ project: "secret-client-app", seconds: 10 * H }],
    heatmap: Array.from({ length: 7 }, () => Array<number>(24).fill(0)),
    streak: { current: 12, longest: 19 },
    highlights: {
      activeDays: 7,
      dailyAverageSeconds: 2 * H + 34 * M,
      bestDay: { day: "2026-12-01", seconds: 6 * H + 12 * M },
    },
    editors: [{ editor: "vscode", seconds: 18 * H }],
    lines: { added: 1840, removed: 620 },
    ...overrides,
  };
}

const ENTRY: LeaderboardEntry = {
  rank: 4,
  username: "demo",
  avatarUrl: null,
  totalSeconds: 18 * H + 2 * M,
  topLanguage: "typescript",
  online: false,
  style: "plain",
  title: null,
  badges: [],
};

const input = (overrides: Partial<CardInput> = {}): CardInput => ({
  week: week(),
  year: week({ range: "365d" }),
  entry: ENTRY,
  ...overrides,
});

describe("cardTime", () => {
  it("pads minutes like a clock, and leaves out hours under one", () => {
    expect([cardTime(18 * H + 2 * M), cardTime(6 * H + 12 * M), cardTime(45 * M)]).toEqual([
      "18h 02m",
      "6h 12m",
      "45m",
    ]);
  });
});

describe("lit", () => {
  it("lights one per 30 minutes, at least one for any time, and at most 16", () => {
    expect([lit(0), lit(60), lit(45 * M), lit(6 * H + 12 * M), lit(12 * H)]).toEqual([
      0, 1, 2, 12, 16,
    ]);
  });
});

describe("availableCards", () => {
  it("offers every card to someone on the board with a streak", () => {
    expect(availableCards(input())).toEqual(["week", "rank", "streak", "best"]);
  });

  it("offers Rank only on the board, and Streak only with a streak", () => {
    const off = input({ entry: null, week: week({ streak: { current: 0, longest: 19 } }) });

    expect(availableCards(off)).toEqual(["week", "best"]);
  });
});

describe("cardContent", () => {
  it("makes This week from the last 7 days, with the rank, each day and the top 3 languages", () => {
    const card = cardContent("week", input());

    expect(card).toMatchObject({
      label: "MY WEEK IN THE EDITOR",
      big: "18H 02M",
      sub: "#4 on the board this week",
      tone: "accent",
      mood: "shades",
      caption: "18h 02m of coding this week, #4 on ForkYou. forkyou.dev",
    });
    expect(card?.detail).toMatchObject({
      kind: "week",
      streak: 12,
      languages: ["typescript", "rust", "go"],
    });
    if (card?.detail.kind !== "week") throw new Error("not a week card");
    expect(card.detail.days.map((d) => d.label)).toEqual([
      "FRI",
      "SAT",
      "SUN",
      "MON",
      "TUE",
      "WED",
      "THU",
    ]);
    expect(card.detail.days[4]).toMatchObject({ time: "6H 12M", lit: 12, best: true });
    expect(card.detail.days[6]).toMatchObject({ today: true, best: false });
  });

  it("says 'My last 7 days' off the board, without a rank", () => {
    const card = cardContent("week", input({ entry: null }));

    expect(card?.sub).toBe("My last 7 days");
    expect(card?.caption).toBe("18h 02m of coding this week on ForkYou. forkyou.dev");
  });

  it("makes Rank with blank rows around yours, never anyone else", () => {
    const card = cardContent("rank", input());

    expect(card).toMatchObject({ big: "#4", sub: "18h 02m in the last 7 days" });
    expect(card?.detail).toEqual({ kind: "rank", rank: 4, time: "18H 02M", above: 2, below: 2 });
  });

  it("puts no blank rows above #1", () => {
    const card = cardContent("rank", input({ entry: { ...ENTRY, rank: 1 } }));

    expect(card?.detail).toMatchObject({ above: 0, below: 2 });
  });

  it("makes Streak with the run, the day it began and the record", () => {
    const card = cardContent("streak", input());

    expect(card).toMatchObject({
      big: "12 DAYS",
      sub: "Coded every day since 22 Nov",
      tone: "amber",
      mood: "party",
      caption: "12 days in a row in the editor. forkyou.dev",
    });
    expect(card?.detail).toEqual({ kind: "streak", current: 12, record: 19 });
  });

  it("makes Longest day from the year, against the daily average", () => {
    const card = cardContent("best", input());

    expect(card).toMatchObject({
      label: "LONGEST DAY THIS YEAR",
      big: "6H 12M",
      sub: "Tuesday 1 Dec · 2.4× my daily average",
      caption: "6h 12m in the editor on Tuesday, my longest day this year. forkyou.dev",
    });
    expect(card?.detail).toMatchObject({
      day: { label: "TUE", lit: 12, best: true },
      average: { label: "AVG", time: "2H 34M", lit: 5 },
    });
  });

  it("refuses a card the user can't make", () => {
    expect(cardContent("rank", input({ entry: null }))).toBeNull();
  });

  it("never puts a project name on any card", () => {
    const all = JSON.stringify(CARD_KINDS.map((kind) => cardContent(kind, input())));

    expect(all).not.toContain("secret-client-app");
  });
});

describe("cardUrl", () => {
  it("puts every option in the image route's query", () => {
    const url = cardUrl({
      card: "streak",
      size: "story",
      style: "ember",
      showNameAndAvatar: false,
      showLanguages: true,
      tz: "Asia/Kolkata",
    });

    expect(url).toBe(
      "/share/card?card=streak&size=story&style=ember&who=0&langs=1&tz=Asia%2FKolkata",
    );
    expect(cardFileName({ card: "streak", size: "story" })).toBe("forkyou-streak-story.png");
  });
});

describe("captionLinks", () => {
  it("opens X, LinkedIn and Bluesky with the caption filled in", () => {
    expect(captionLinks("12 days in a row. forkyou.dev")).toEqual([
      { name: "X", href: "https://x.com/intent/post?text=12%20days%20in%20a%20row.%20forkyou.dev" },
      {
        name: "LinkedIn",
        href: "https://www.linkedin.com/feed/?shareActive=true&text=12%20days%20in%20a%20row.%20forkyou.dev",
      },
      {
        name: "Bluesky",
        href: "https://bsky.app/intent/compose?text=12%20days%20in%20a%20row.%20forkyou.dev",
      },
    ]);
  });
});

describe("shareNudge", () => {
  const today = "2026-12-03";
  const best = { day: today, seconds: 6 * H + 12 * M };
  const onBest = week({ highlights: { ...week().highlights, bestDay: best } });

  it("nudges Streak when a streak badge was just earned", () => {
    expect(shareNudge({ week: week(), unseen: [{ badge: "kindling", tier: 1 }] })).toEqual({
      card: "streak",
      text: "Kindling, and 12 days in a row.",
      key: "streak:kindling",
    });
  });

  it("nudges Longest day when today is the longest this year", () => {
    expect(shareNudge({ week: onBest, year: onBest, unseen: [] })).toEqual({
      card: "best",
      text: "6h 12m, your longest day this year.",
      key: `best:${today}`,
    });
  });

  it("stays quiet otherwise, and for badges that aren't streaks", () => {
    expect(
      shareNudge({ week: week(), year: week(), unseen: [{ badge: "seedling", tier: 1 }] }),
    ).toBeNull();
  });

  it("only fetches the year when today is the best day of the week", () => {
    expect(mayBeLongestDay(onBest)).toBe(true);
    expect(mayBeLongestDay(week())).toBe(false);
  });
});

describe("cardChoices", () => {
  it("lists every card, with whether it can be made and the caption it starts with", () => {
    expect(cardChoices(input({ entry: null }))).toEqual([
      {
        kind: "week",
        available: true,
        caption: "18h 02m of coding this week on ForkYou. forkyou.dev",
      },
      { kind: "rank", available: false, caption: null },
      { kind: "streak", available: true, caption: "12 days in a row in the editor. forkyou.dev" },
      {
        kind: "best",
        available: true,
        caption: "6h 12m in the editor on Tuesday, my longest day this year. forkyou.dev",
      },
    ]);
  });
});

describe("cardChoicesUrl", () => {
  it("asks in the browser's zone, and for the year only when it's needed", () => {
    expect(cardChoicesUrl("Europe/Berlin", false)).toBe("/share/card/options?tz=Europe%2FBerlin");
    expect(cardChoicesUrl("Europe/Berlin", true)).toBe(
      "/share/card/options?tz=Europe%2FBerlin&year=1",
    );
  });
});
