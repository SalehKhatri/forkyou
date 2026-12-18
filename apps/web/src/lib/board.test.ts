import { type LeaderboardEntry, RANK_CHANGE_HOURS } from "@forkyou/shared";
import { describe, expect, it } from "vitest";
import {
  behindNote,
  CHANGE_SINCE,
  codingNowLabel,
  findSpot,
  movementText,
  offBoardNote,
  ordinal,
  passedSomeone,
  rankMovement,
  spotLines,
} from "./board";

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
      movement: null,
      passed: null,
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
      movement: null,
      passed: null,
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
    expect(spot && spotLines(spot, "week")).toEqual([
      { mood: "focus", text: "10m to pass tove. One short session does it." },
      { mood: "party", text: "20m more and the top 10 is yours." },
      { mood: "happy", text: "You're 10m ahead of ken. Keep the gap." },
    ]);
  });

  it("sizes up longer gaps", () => {
    const wide = findSpot([entry(1, "ada", 600), entry(2, "you", 450)], "you");
    expect(wide && spotLines(wide, "week")[0]?.text).toBe("2h 30m to pass ada. Chip away at it.");

    const afternoon = findSpot([entry(1, "ada", 100), entry(2, "you", 10)], "you");
    expect(afternoon && spotLines(afternoon, "week")[0]?.text).toBe(
      "1h 30m to pass ada. That's one long afternoon.",
    );
  });

  it("starts with who you passed, named only here on the board", () => {
    const moved = movedFrom(board(15, NAMES), { you: 14, ken: 12 });
    const spot = findSpot(moved, "you");

    expect(spot && spotLines(spot, "week")[0]).toEqual({
      mood: "party",
      text: "You passed ken. You're #12 this week.",
    });
    expect(spot && spotLines(spot, "day")[0]?.text).toBe("You passed ken. You're #12 today.");
  });

  it("cheers #1", () => {
    const spot = findSpot(board(20, NAMES), "ada");
    expect(spot && spotLines(spot, "week")[0]).toEqual({
      mood: "shades",
      text: "#1. Everyone's chasing you now.",
    });
  });
});

/** `entries` with each person's earlier rank set, by username (null: new). */
function movedFrom(entries: LeaderboardEntry[], before: Record<string, number | null>) {
  return entries.map((e) =>
    e.username in before ? { ...e, previousRank: before[e.username] } : e,
  );
}

describe("rankMovement", () => {
  it("is how many places someone moved since the comparison point", () => {
    expect(rankMovement({ rank: 4, previousRank: 7 })).toEqual({ kind: "up", places: 3 });
    expect(rankMovement({ rank: 9, previousRank: 8 })).toEqual({ kind: "down", places: 1 });
    expect(rankMovement({ rank: 90, previousRank: 140 })).toEqual({ kind: "up", places: 50 });
  });

  it("is new for someone with no time back then, and nothing when unchanged or unknown", () => {
    expect(rankMovement({ rank: 5, previousRank: null })).toEqual({ kind: "new" });
    expect(rankMovement({ rank: 5, previousRank: 5 })).toBeNull();
    // An API that predates previousRank: unknown, never "new" (ADR 0016).
    expect(rankMovement({ rank: 5 })).toBeNull();
  });
});

describe("CHANGE_SINCE", () => {
  it("says the comparison points the API uses", () => {
    // The words are written out here; if the offsets ever change, so must they.
    expect(RANK_CHANGE_HOURS).toEqual({ day: 1, week: 24, month: 24 });
    expect(CHANGE_SINCE).toEqual({
      day: "in the last hour",
      week: "since yesterday",
      month: "since yesterday",
    });
  });
});

describe("movementText", () => {
  it("says it in words, against each board's comparison point", () => {
    expect(movementText({ kind: "up", places: 3 }, "week")).toBe("Up 3 places since yesterday");
    expect(movementText({ kind: "down", places: 1 }, "month")).toBe("Down 1 place since yesterday");
    expect(movementText({ kind: "up", places: 2 }, "day")).toBe("Up 2 places in the last hour");
    expect(movementText({ kind: "new" }, "week")).toBe("New on the board since yesterday");
    expect(movementText({ kind: "new" }, "day")).toBe("New on the board in the last hour");
  });
});

describe("passedSomeone", () => {
  const entries = board(15, NAMES); // tove #11, you #12, ken #13

  it("names the person now closest below you who was above you", () => {
    const moved = movedFrom(entries, { you: 14, ken: 12, dev14: 13 });

    expect(passedSomeone(moved, "you")?.username).toBe("ken");
  });

  it("is nobody unless you moved up yourself", () => {
    // You dropped from 10 to 12; ken fell further, from 9 to 13. That isn't a pass.
    const dropped = movedFrom(entries, { you: 10, ken: 9 });
    const stayed = movedFrom(entries, { you: 12, ken: 11 });
    const fresh = movedFrom(entries, { you: null, ken: 3 });

    expect(passedSomeone(dropped, "you")).toBeNull();
    expect(passedSomeone(stayed, "you")).toBeNull();
    expect(passedSomeone(fresh, "you")).toBeNull();
  });

  it("never names someone who is still above you", () => {
    // tove stayed above you at #11, though her earlier rank (11) was better than yours (14).
    const moved = movedFrom(entries, { tove: 11, you: 14 });

    expect(passedSomeone(moved, "you")).toBeNull();
  });

  it("only counts people with an earlier rank, and is nobody off the board", () => {
    const moved = movedFrom(entries, { you: 14, ken: null });

    expect(passedSomeone(moved, "you")).toBeNull();
    expect(passedSomeone(moved, "nobody")).toBeNull();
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

describe("the friends board", () => {
  it("chases the friend above you by place (for 1st), with no top-10 milestones", () => {
    const friends = [entry(1, "ada", 300), entry(2, "you", 222), entry(3, "linus", 100)];

    const spot = findSpot(friends, "you", { board: "friends" });

    expect(spot?.goals.map((g) => [g.title, g.sub])).toEqual([["Pass ada", "for 1st"]]);
    expect(spot && spotLines(spot, "week", "friends")).toEqual([
      { mood: "focus", text: "1h 18m to pass ada. That's one long afternoon." },
      { mood: "happy", text: "You're 2h 2m ahead of linus. Keep the gap." },
    ]);
  });

  it("names the friend behind you by place, as the spot does", () => {
    const spot = findSpot([entry(1, "you", 300), entry(2, "ada", 289)], "you", {
      board: "friends",
    });

    expect(spot && behindNote(spot, "friends")).toBe("ada in 2nd is 11m behind you.");
  });

  it("cheers first place among friends in its own words", () => {
    const spot = findSpot([entry(1, "you", 300), entry(2, "ada", 100)], "you", {
      board: "friends",
    });

    expect(spot && spotLines(spot, "day", "friends")[0]).toEqual({
      mood: "shades",
      text: "First among your friends. They're all chasing you.",
    });
  });
});

describe("ordinal", () => {
  it("says 1st, 2nd, 3rd and 4th, with 11th to 13th as the exceptions", () => {
    expect([1, 2, 3, 4, 11, 12, 13, 21, 22, 101, 111].map(ordinal)).toEqual([
      "1st",
      "2nd",
      "3rd",
      "4th",
      "11th",
      "12th",
      "13th",
      "21st",
      "22nd",
      "101st",
      "111th",
    ]);
  });
});
