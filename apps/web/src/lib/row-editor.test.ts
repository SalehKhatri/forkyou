import type { BadgeId, LeaderboardEntry } from "@forkyou/shared";
import { describe, expect, it } from "vitest";
import {
  describeRow,
  earnedTiers,
  pinOptions,
  previewRows,
  styleOptions,
  titleOptions,
} from "./row-editor";

const earned = (...tiers: [BadgeId, number][]) => new Map<BadgeId, number>(tiers);

function entry(rank: number, username: string): LeaderboardEntry {
  return {
    rank,
    username,
    avatarUrl: null,
    totalSeconds: (20 - rank) * 3600,
    topLanguage: null,
    online: false,
    style: "plain",
    title: null,
    badges: [],
  };
}
const BOARD = ["ada", "linus", "grace", "demo", "rook", "mira", "juno"].map((n, i) =>
  entry(i + 1, n),
);

describe("earnedTiers", () => {
  it("keeps the best tier of each badge", () => {
    const at = "2026-11-16T12:00:00.000Z";
    const tiers = earnedTiers({
      earned: [
        { badge: "night-owl", tier: 1, earnedAt: at, seen: true },
        { badge: "night-owl", tier: 2, earnedAt: at, seen: true },
        { badge: "seedling", tier: 1, earnedAt: at, seen: true },
      ],
      progress: [],
    });

    expect([...tiers]).toEqual([
      ["night-owl", 2],
      ["seedling", 1],
    ]);
  });
});

describe("styleOptions", () => {
  it("unlocks a style with its badge and says which one", () => {
    const options = styleOptions(earned(["kindling", 1]), false);

    expect(options.find((o) => o.id === "plain")).toMatchObject({
      locked: null,
      note: "For everyone",
    });
    expect(options.find((o) => o.id === "ember")).toMatchObject({
      locked: null,
      note: "Unlocked by Kindling",
    });
    expect(options.find((o) => o.id === "gold")).toMatchObject({ locked: "Earn Top 10" });
  });

  it("locks Night while moment badges are hidden, even once earned", () => {
    const night = (show: boolean) =>
      styleOptions(earned(["night-owl", 1]), show).find((o) => o.id === "night");

    expect(night(false)).toMatchObject({ locked: "Show your moment badges to use it" });
    expect(night(true)).toMatchObject({ locked: null, note: "Unlocked by Night owl" });
  });

  it("keeps a saved Night style pickable while moment badges are hidden, and says it's hidden", () => {
    const night = styleOptions(earned(["night-owl", 1]), false, "night").find(
      (o) => o.id === "night",
    );

    expect(night).toMatchObject({ locked: null, note: "Kept, but hidden for now" });
  });
});

describe("titleOptions", () => {
  it("keeps a saved moment title pickable while moment badges are hidden, but locks the others", () => {
    const options = titleOptions(earned(["night-owl", 1], ["early-bird", 1]), false, "night-owl");

    expect(options.find((o) => o.id === "night-owl")).toMatchObject({
      locked: null,
      note: "Kept, but hidden for now",
    });
    expect(options.find((o) => o.id === "early-bird")).toMatchObject({
      locked: "Show your moment badges to use it",
    });
  });

  it("lists the titles you can pick first, and names the tier one needs", () => {
    const options = titleOptions(earned(["top-10", 1], ["seedling", 1]), false);

    expect(options[0]).toMatchObject({ id: "first-hour-club", locked: null });
    expect(options.find((o) => o.id === "top-10-regular")).toMatchObject({
      locked: "Earn Top 10 II",
    });
  });
});

describe("pinOptions", () => {
  it("offers only earned badges, at their best tier", () => {
    const options = pinOptions(earned(["polyglot", 3], ["seedling", 1]), false, []);

    expect(options.map((o) => o.label)).toEqual(["Seedling", "Polyglot III"]);
  });

  it("allows three pins, then asks to unpin one", () => {
    const tiers = earned(["spark", 1], ["kindling", 1], ["seedling", 1], ["polyglot", 1]);
    const options = pinOptions(tiers, false, ["spark", "kindling", "seedling"]);

    expect(options.find((o) => o.badge === "polyglot")?.locked).toBe("Unpin one to pin another");
    expect(options.find((o) => o.badge === "spark")).toMatchObject({ pinned: true, locked: null });
  });

  it("keeps moment badges unpinnable while they're hidden", () => {
    const owl = pinOptions(earned(["night-owl", 1]), false, [])[0];

    expect(owl?.locked).toBe("Show your moment badges to pin it");
  });

  it("lets you unpin a moment badge you pinned before hiding them, and says it's hidden", () => {
    const owl = pinOptions(earned(["night-owl", 1]), false, ["night-owl"])[0];

    expect(owl).toMatchObject({ pinned: true, locked: null, hidden: true });
  });

  it("marks no pin hidden while moment badges are shown", () => {
    const owl = pinOptions(earned(["night-owl", 1]), true, ["night-owl"])[0];

    expect(owl).toMatchObject({ pinned: true, locked: null, hidden: false });
  });
});

describe("previewRows", () => {
  const you = { ...entry(4, "demo"), style: "ember" as const };

  it("puts your row among two people either side, as you're editing it", () => {
    const { rows, youIndex } = previewRows(BOARD, you);

    expect(rows.map((r) => r.username)).toEqual(["linus", "grace", "demo", "rook", "mira"]);
    expect(youIndex).toBe(2);
    expect(rows[2]?.style).toBe("ember");
  });

  it("keeps five rows at the top of the board", () => {
    expect(previewRows(BOARD, { ...entry(1, "ada") }).rows.map((r) => r.username)).toEqual([
      "ada",
      "linus",
      "grace",
      "demo",
      "rook",
    ]);
  });

  it("shows the top two and you, without a rank, when you're not on the board", () => {
    const off = { ...entry(1, "ivo"), rank: null, totalSeconds: null };
    const { rows, youIndex } = previewRows(BOARD, off);

    expect(rows.map((r) => r.username)).toEqual(["ada", "linus", "ivo"]);
    expect(rows[2]?.rank).toBeNull();
    expect(youIndex).toBe(2);
  });
});

describe("describeRow", () => {
  const plain = { style: "plain" as const, title: null, pinnedBadges: [] as BadgeId[] };

  it("says what everyone sees, from your real choices", () => {
    const shown = {
      style: "ember" as const,
      title: "streak-keeper" as const,
      badges: [
        { badge: "kindling" as const, tier: 1 },
        { badge: "seedling" as const, tier: 1 },
      ],
    };
    const chosen = {
      style: "ember" as const,
      title: "streak-keeper" as const,
      pinnedBadges: ["kindling", "seedling"] as BadgeId[],
    };

    expect(describeRow(shown, chosen)).toBe(
      "This is how everyone sees you on the leaderboard: the Ember style (unlocked by Kindling), the title “Streak keeper” and 2 pinned badges.",
    );
  });

  it("says when parts from moment badges are hidden", () => {
    const chosen = { style: "night" as const, title: null, pinnedBadges: [] as BadgeId[] };

    expect(describeRow({ style: "plain", title: null, badges: [] }, chosen)).toBe(
      "This is how everyone sees you on the leaderboard: the plain row, for now. The parts from moment badges stay hidden while those are.",
    );
    expect(describeRow({ style: "plain", title: null, badges: [] }, plain)).toBe(
      "This is how everyone sees you on the leaderboard: the plain row, for now.",
    );
  });
});
