import type { PublicProfile } from "@forkyou/shared";
import { describe, expect, it } from "vitest";
import { publicBoards, publicLines } from "./public-profile";

const H = 3600;

function profile(overrides: Partial<PublicProfile> = {}): PublicProfile {
  return {
    username: "ada",
    avatarUrl: null,
    boards: [],
    week: { totalSeconds: 0, topLanguage: null },
    codingNow: null,
    streak: 0,
    badges: [],
    row: { style: "plain", title: null, badges: [] },
    ...overrides,
  };
}

describe("publicBoards", () => {
  it("orders the boards from 24 hours to 30 days, keeping where they were on each", () => {
    const boards = publicBoards(
      profile({
        boards: [
          { range: "month", rank: 9, totalSeconds: 90 * H, previousRank: 9 },
          { range: "day", rank: 3, totalSeconds: 5 * H, previousRank: 5 },
          { range: "week", rank: 4, totalSeconds: 30 * H, previousRank: null },
        ],
      }),
    );

    expect(boards).toEqual([
      { range: "day", rank: 3, totalSeconds: 5 * H, previousRank: 5 },
      { range: "week", rank: 4, totalSeconds: 30 * H, previousRank: null },
      { range: "month", rank: 9, totalSeconds: 90 * H, previousRank: 9 },
    ]);
  });
});

describe("publicLines", () => {
  it("leads with a place in the top 3, then coding now and the week", () => {
    const lines = publicLines(
      profile({
        codingNow: { language: "rust" },
        streak: 12,
        boards: [
          { range: "day", rank: 3, totalSeconds: 5 * H },
          { range: "week", rank: 2, totalSeconds: 30 * H },
        ],
        week: { totalSeconds: 30 * H, topLanguage: "rust" },
      }),
    );

    expect(lines).toEqual([
      { mood: "shades", text: "#2 on this week's board." },
      { mood: "focus", text: "ada is coding in Rust right now. Shh." },
      { mood: "happy", text: "30h 0m this week, mostly Rust." },
    ]);
  });

  it("leaves a place outside the top 3 to the board panel, and leads with the week", () => {
    const lines = publicLines(
      profile({
        codingNow: { language: null },
        boards: [{ range: "day", rank: 4, totalSeconds: 40 * 60 }],
        week: { totalSeconds: 5 * H, topLanguage: "go" },
      }),
    );

    expect(lines).toEqual([
      { mood: "focus", text: "ada is coding right now. Shh." },
      { mood: "happy", text: "5h 0m this week, mostly Go." },
    ]);
  });

  it("cheers a #1, and leaves out a language they have none of", () => {
    const lines = publicLines(
      profile({
        boards: [{ range: "day", rank: 1, totalSeconds: 5 * H }],
        week: { totalSeconds: 5 * H, topLanguage: null },
      }),
    );

    expect(lines).toEqual([
      { mood: "shades", text: "#1 on today's board. Everyone's chasing ada." },
      { mood: "happy", text: "5h 0m this week." },
    ]);
  });

  it("leaves the streak to its own card", () => {
    const lines = publicLines(
      profile({ streak: 30, week: { totalSeconds: H, topLanguage: null } }),
    );

    expect(lines).toEqual([{ mood: "happy", text: "1h 0m this week." }]);
  });

  it("falls asleep when there's nothing to say", () => {
    expect(publicLines(profile())).toEqual([
      { mood: "sleep", text: "Nothing from ada this week. Yet." },
    ]);
  });
});
