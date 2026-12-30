import { HEARD_FROM } from "@forkyou/shared";
import { describe, expect, it } from "vitest";
import {
  afterWelcome,
  asksHeardFrom,
  HEARD_FROM_LABELS,
  welcomePath,
  welcomeReturn,
} from "./welcome";

describe("welcomePath", () => {
  it("carries a page sign-in may return to, and drops anything else", () => {
    expect(welcomePath("/settings")).toBe("/welcome?next=%2Fsettings");
    expect(welcomePath("/leaderboard?range=week&board=friends")).toBe(
      "/welcome?next=%2Fleaderboard%3Frange%3Dweek%26board%3Dfriends",
    );
    expect(welcomePath("/admin")).toBe("/welcome");
    expect(welcomePath("//evil.example")).toBe("/welcome");
    expect(welcomePath()).toBe("/welcome");
  });
});

describe("welcomeReturn", () => {
  it("goes back only to pages sign-in allows, else to the board", () => {
    expect(welcomeReturn("/u/ada")).toBe("/u/ada");
    expect(welcomeReturn("https://evil.example")).toBe("/leaderboard");
    expect(welcomeReturn(undefined)).toBe("/leaderboard");
  });
});

describe("afterWelcome", () => {
  it("sets up the editor first when there's no key, unless it isn't VS Code", () => {
    expect(afterWelcome("/u/ada", false, "vscode")).toBe("/settings#editor");
    expect(afterWelcome("/u/ada", false, null)).toBe("/settings#editor");
    expect(afterWelcome("/u/ada", false, "other")).toBe("/u/ada");
    expect(afterWelcome("/u/ada", true, "vscode")).toBe("/u/ada");
  });
});

describe("asksHeardFrom", () => {
  const now = new Date("2026-12-29T12:00:00.000Z");

  it("asks accounts made in the last 24 hours, to the millisecond", () => {
    expect(asksHeardFrom("2026-12-28T12:00:00.001Z", now)).toBe(true);
    expect(asksHeardFrom("2026-12-28T12:00:00.000Z", now)).toBe(false);
  });
});

it("labels every source", () => {
  expect(Object.keys(HEARD_FROM_LABELS).sort()).toEqual([...HEARD_FROM].sort());
});
