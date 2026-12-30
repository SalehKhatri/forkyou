import type { LeaderboardEntry } from "@forkyou/shared";

type Row = Pick<LeaderboardEntry, "style" | "title" | "badges">;

/** What a few people chose from the badges they earned. */
const ROWS: Record<string, Row> = {
  ada: {
    style: "gold",
    title: "top-10-regular",
    badges: [
      { badge: "top-10", tier: 2 },
      { badge: "centurion", tier: 1 },
      { badge: "polyglot", tier: 3 },
    ],
  },
  linus: {
    style: "night",
    title: "night-owl",
    badges: [
      { badge: "night-owl", tier: 2 },
      { badge: "branching-out", tier: 1 },
    ],
  },
  grace: { style: "pixel", title: null, badges: [{ badge: "deep-roots", tier: 1 }] },
  demo: {
    style: "ember",
    title: "streak-keeper",
    badges: [
      { badge: "bonfire", tier: 1 },
      { badge: "kindling", tier: 1 },
    ],
  },
};
const PLAIN: Row = { style: "plain", title: null, badges: [] };

/** A few chose a display name: short, long enough to wrap, and right-to-left. */
const DISPLAY_NAMES: Record<string, string> = {
  ada: "Ada Lovelace",
  grace: "Grace Brewster Murray Hopper",
  noor: "نور الهدى",
  tove: "Tove",
};

/** Where a few of them were at the comparison point, so every kind of movement shows. */
const PREVIOUS: Record<string, number | null> = {
  linus: 3,
  grace: 2,
  demo: null,
  you: 14,
  ken: 12,
  ivo: 13,
};

/**
 * A made-up board for /dev/ui and tests, never shown as real people: "you" at #12 with tove just
 * above and ken just below.
 */
const PEOPLE: Array<[string, string | null, number, boolean]> = [
  ["ada", "rust", 1868, true],
  ["linus", "c", 1661, false],
  ["grace", "go", 1335, true],
  ["demo", "typescript", 1082, true],
  ["rook", "python", 947, false],
  ["mira", "go", 860, false],
  ["juno", "kotlin", 785, false],
  ["kay", "c", 751, false],
  ["noor", "rust", 704, false],
  ["matz", "ruby", 662, true],
  ["tove", "elixir", 658, false],
  ["you", "typescript", 580, false],
  ["ken", "go", 542, false],
  ["ivo", null, 410, false],
  ["sol", "python", 388, false],
  ["pip", "markdown", 201, false],
];

export const SAMPLE_BOARD: LeaderboardEntry[] = PEOPLE.map(
  ([username, topLanguage, minutes, online], k) => ({
    rank: k + 1,
    username,
    displayName: DISPLAY_NAMES[username] ?? null,
    avatarUrl: null,
    totalSeconds: minutes * 60,
    topLanguage,
    online,
    ...(ROWS[username] ?? PLAIN),
    previousRank: username in PREVIOUS ? PREVIOUS[username] : k + 1,
  }),
);
