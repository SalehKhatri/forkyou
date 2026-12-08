import type { LeaderboardEntry } from "@forkyou/shared";

/**
 * A made-up board for /dev/ui and tests: 16 invented people, "you" at #12 with tove just above
 * and ken just below, as on the leaderboard design. Never shown as real people.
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
    avatarUrl: null,
    totalSeconds: minutes * 60,
    topLanguage,
    online,
    style: "plain",
    title: null,
    badges: [],
  }),
);
