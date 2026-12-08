import type { LeaderboardEntry } from "@forkyou/shared";
import { describe, expect, it } from "vitest";
import { behindNote, codingNowLabel, findSpot, offBoardNote, spotLines } from "./board";

const M = 60;

function entry(rank: number, username: string, minutes: number): LeaderboardEntry {
  return {
    rank,
    username,
    avatarUrl: null,
    totalSeconds: minutes * M,
    topLanguage: null,
    online: false,
    style: "plain",
    title: null,
    badges: [],
  };
}

/** A board of `n` people from 2,000 minutes down, 10 minutes apart, with some names swapped in. */
function board(n: number, names: Record<number, string> = {}): LeaderboardEntry[] {
  return Array.from({ length: n }, (_, k) =>
    entry(k + 1, names[k + 1] ?? `dev${k + 1}`, 2000 - k * 10),
  );
}

const NAMES = { 1: "ada", 3: "grace", 10: "matz", 11: "tove", 12: "you", 13: "ken" };

describe("findSpot", () => {
  it("chases the person above and the top 10, with the person behind", () => {
    expect(findSpot(board(20, NAMES), "you")).toEqual({
      rank: 12,
      seconds: 1890 * M,
      goals: [
        { title: "Pass tove", sub: "for #11", leftSeconds: 10 * M, progress: 99, tone: "accent" },
        {
          title: "Reach the top 10",
          sub: "pass matz",
          leftSeconds: 20 * M,
          progress: 99,
          tone: "win",
        },
      ],
      behind: { username: "ken", rank: 13, gapSeconds: 10 * M },
    });
  });

  it("aims for the top 3 once passing the next person gets you into the top 10", () => {
    const spot = findSpot(board(20, NAMES), "tove");
    expect(spot?.goals.map((g) => [g.title, g.sub])).toEqual([
      ["Pass matz", "for #10"],
      ["Reach the top 3", "pass grace"],
    ]);
  });

  it("has only the person above to pass at #4", () => {
    expect(findSpot(board(20), "dev4")?.goals.map((g) => g.title)).toEqual(["Pass dev3"]);
  });

  it("has nothing to chase at #1", () => {
    expect(findSpot(board(20, NAMES), "ada")).toEqual({
      rank: 1,
      seconds: 2000 * M,
      goals: [],
      behind: { username: "dev2", rank: 2, gapSeconds: 10 * M },
    });
  });

  it("has nobody behind at the bottom", () => {
    expect(findSpot(board(5), "dev5")?.behind).toBeNull();
  });

  it("is null for someone not on the board", () => {
    expect(findSpot(board(20, NAMES), "linus")).toBeNull();
  });
});

describe("behindNote", () => {
  it("names the person right behind you", () => {
    const spot = findSpot(board(20, NAMES), "you");
    expect(spot && behindNote(spot)).toBe("ken at #13 is 10m behind you.");
  });

  it("is null at the bottom", () => {
    const spot = findSpot(board(5), "dev5");
    expect(spot && behindNote(spot)).toBeNull();
  });
});

describe("spotLines", () => {
  it("talks about the next person, the milestone and who's behind", () => {
    const spot = findSpot(board(20, NAMES), "you");
    expect(spot && spotLines(spot)).toEqual([
      { mood: "focus", text: "10m to pass tove. One short session does it." },
      { mood: "party", text: "20m more and the top 10 is yours." },
      { mood: "happy", text: "You're 10m ahead of ken. Keep the gap." },
    ]);
  });

  it("sizes up longer gaps", () => {
    const wide = findSpot([entry(1, "ada", 600), entry(2, "you", 450)], "you");
    expect(wide && spotLines(wide)[0]?.text).toBe("2h 30m to pass ada. Chip away at it.");

    const afternoon = findSpot([entry(1, "ada", 100), entry(2, "you", 10)], "you");
    expect(afternoon && spotLines(afternoon)[0]?.text).toBe(
      "1h 30m to pass ada. That's one long afternoon.",
    );
  });

  it("cheers #1", () => {
    const spot = findSpot(board(20, NAMES), "ada");
    expect(spot && spotLines(spot)[0]).toEqual({
      mood: "shades",
      text: "#1. Everyone's chasing you now.",
    });
  });
});

describe("offBoardNote", () => {
  it("gives the time to beat when the board is full", () => {
    expect(offBoardNote(board(100))).toBe("#100 has 16h 50m. Get past that and you're on it.");
  });

  it("just asks for some coding while there's room", () => {
    expect(offBoardNote(board(40))).toBe("Code a little and you're on it.");
  });
});

describe("codingNowLabel", () => {
  it("counts people coding right now", () => {
    expect(codingNowLabel(37)).toBe("37 people coding right now");
    expect(codingNowLabel(1)).toBe("1 person coding right now");
  });

  it("says nothing when nobody is", () => {
    expect(codingNowLabel(0)).toBeNull();
  });
});
