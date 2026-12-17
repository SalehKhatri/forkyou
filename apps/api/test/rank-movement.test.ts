import { LEADERBOARD_SIZE } from "@forkyou/shared";
import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { users } from "../src/db/schema.js";
import { getLeaderboard } from "../src/services/leaderboard.js";
import { codedAt, createUser, makeApp, NOW, setupTestDb } from "./helpers.js";

// Rank movement (ADR 0016): each entry's previousRank is its place at the board's comparison
// point, 1 hour ago on the 24-hour board and 24 hours ago on the 7- and 30-day boards.

const db = setupTestDb();
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const ago = (ms: number) => new Date(NOW.getTime() - ms).toISOString();

/** username → previousRank, in board order. */
async function movement(range: "day" | "week" | "month", now = NOW) {
  const board = await getLeaderboard(db, range, now);
  return board.entries.map((e) => [e.username, e.rank, e.previousRank]);
}

describe("previousRank", () => {
  it("is each person's place 24 hours ago on the 7-day board", async () => {
    const ada = await createUser(db, "ada");
    const linus = await createUser(db, "linus");
    await codedAt(db, linus.id, ago(3 * DAY), 120);
    await codedAt(db, ada.id, ago(3 * DAY), 60);
    await codedAt(db, ada.id, ago(2 * HOUR), 90); // ada overtakes linus today

    expect(await movement("week")).toEqual([
      ["ada", 1, 2],
      ["linus", 2, 1],
    ]);
  });

  it("is each person's place an hour ago on the 24-hour board", async () => {
    const ada = await createUser(db, "ada");
    const linus = await createUser(db, "linus");
    await codedAt(db, linus.id, ago(5 * HOUR), 60);
    await codedAt(db, ada.id, ago(4 * HOUR), 45);
    await codedAt(db, ada.id, ago(30 * MINUTE), 30); // ada's last half hour moves her up

    expect(await movement("day")).toEqual([
      ["ada", 1, 2],
      ["linus", 2, 1],
    ]);
  });

  it("is null for someone with no time in the earlier window", async () => {
    const ada = await createUser(db, "ada");
    const linus = await createUser(db, "linus");
    await codedAt(db, ada.id, ago(3 * DAY), 60);
    await codedAt(db, linus.id, ago(2 * HOUR), 30); // linus's first time this week is today

    expect(await movement("week")).toEqual([
      ["ada", 1, 1],
      ["linus", 2, null],
    ]);
  });

  it("counts the earlier window's partial days up to, and not past, the comparison point", async () => {
    // NOW is 12:00 UTC, so the 7-day board's comparison point is 12:00 yesterday. The earlier
    // window's last day runs from midnight UTC yesterday to that point.
    const ada = await createUser(db, "ada");
    const linus = await createUser(db, "linus");
    const grace = await createUser(db, "grace");
    await codedAt(db, ada.id, ago(DAY + 2 * HOUR), 35); // 10:00 yesterday: before the point
    await codedAt(db, linus.id, ago(DAY - HOUR), 60); // 13:00 yesterday: after it
    // The earlier window starts at 12:00 eight days ago: 20 minutes after that count, an hour just
    // before it doesn't. Grace also coded this week, so she's on the board now.
    await codedAt(db, grace.id, ago(8 * DAY - HOUR), 20);
    await codedAt(db, grace.id, ago(8 * DAY + HOUR), 60);
    await codedAt(db, grace.id, ago(4 * DAY), 10);

    expect(await movement("week")).toEqual([
      ["linus", 1, null],
      ["ada", 2, 1],
      ["grace", 3, 2],
    ]);
  });

  it("can be beyond the board's size for someone climbing from off it", async () => {
    // LEADERBOARD_SIZE people coded yesterday; the climber only today, but more than all of them.
    for (let i = 0; i < LEADERBOARD_SIZE; i++) {
      const user = await createUser(db, `coder${String(i).padStart(3, "0")}`);
      await codedAt(db, user.id, ago(DAY + 3 * HOUR), 60 - (i % 30));
    }
    const climber = await createUser(db, "zz-climber");
    await codedAt(db, climber.id, ago(DAY + HOUR), 15); // last place yesterday
    await codedAt(db, climber.id, ago(5 * HOUR), 120);

    const board = await getLeaderboard(db, "week", NOW);

    expect(board.entries).toHaveLength(LEADERBOARD_SIZE);
    expect(board.entries[0]).toMatchObject({
      username: "zz-climber",
      rank: 1,
      previousRank: LEADERBOARD_SIZE + 1,
    });
  });

  it("breaks ties by username, now and at the comparison point", async () => {
    const linus = await createUser(db, "linus");
    const ada = await createUser(db, "ada");
    await codedAt(db, linus.id, ago(3 * DAY), 60);
    await codedAt(db, ada.id, ago(3 * DAY), 60);

    expect(await movement("week")).toEqual([
      ["ada", 1, 1],
      ["linus", 2, 2],
    ]);
  });

  it("gives the board's last place in a tie to the earlier name", async () => {
    // One more person than the board holds, all with the same total.
    for (let i = 0; i <= LEADERBOARD_SIZE; i++) {
      const user = await createUser(db, `tied${String(i).padStart(3, "0")}`);
      await codedAt(db, user.id, ago(3 * DAY), 30);
    }

    const board = await getLeaderboard(db, "week", NOW);
    const names = board.entries.map((e) => e.username);

    expect(names.at(-1)).toBe(`tied${String(LEADERBOARD_SIZE - 1).padStart(3, "0")}`);
    expect(names).not.toContain(`tied${String(LEADERBOARD_SIZE).padStart(3, "0")}`);
  });

  it("leaves hidden accounts out of both rankings, so hiding someone moves nobody", async () => {
    const ada = await createUser(db, "ada");
    const linus = await createUser(db, "linus");
    const grace = await createUser(db, "grace");
    await codedAt(db, ada.id, ago(3 * DAY), 90);
    await codedAt(db, linus.id, ago(3 * DAY), 60);
    await codedAt(db, grace.id, ago(3 * DAY), 30);
    await db.update(users).set({ leaderboardHiddenAt: NOW }).where(eq(users.id, ada.id));

    expect(await movement("week")).toEqual([
      ["linus", 1, 1],
      ["grace", 2, 2],
    ]);
  });

  it("is sent with every entry by GET /v1/leaderboard", async () => {
    const ada = await createUser(db, "ada");
    await codedAt(db, ada.id, ago(3 * DAY), 60);
    // The board is cached by range, so ask with a fresh app at NOW.
    const res = await makeApp(db).request("/v1/leaderboard?range=week");
    const body = (await res.json()) as { entries: Record<string, unknown>[] };

    expect(res.status).toBe(200);
    expect(body.entries).toEqual([
      expect.objectContaining({ username: "ada", rank: 1, previousRank: 1 }),
    ]);
  });
});

describe("previousRank at day boundaries", () => {
  it("handles the 24-hour board's hour crossing midnight UTC", async () => {
    const now = new Date("2026-11-16T00:30:00.000Z");
    const ada = await createUser(db, "ada");
    const linus = await createUser(db, "linus");
    // Now is 00:30, so the comparison point is 23:30 yesterday: its window is [23:30 two days ago,
    // 23:30 yesterday), two partial UTC days with nothing whole between them.
    await codedAt(db, ada.id, "2026-11-15T00:40:00.000Z", 40);
    await codedAt(db, linus.id, "2026-11-15T23:00:00.000Z", 30);
    // After the comparison point, across midnight: linus pulls ahead.
    await codedAt(db, linus.id, "2026-11-15T23:45:00.000Z", 30);

    expect(await movement("day", now)).toEqual([
      ["linus", 1, 2],
      ["ada", 2, 1],
    ]);
  });

  // Each partial day is read on its shorter side: before 12:00 UTC by subtracting the part outside
  // the window from the day's total, after it by summing the part inside. Both must be exact.
  for (const time of ["06:00", "18:00"]) {
    it(`counts both partial days exactly at ${time} UTC`, async () => {
      const now = new Date(`2026-11-16T${time}:00.000Z`);
      const earlierBy = (ms: number) => new Date(now.getTime() - ms).toISOString();
      const ada = await createUser(db, "ada");
      const linus = await createUser(db, "linus");
      // The 7-day board's first day (and the earlier window's last), 3 hours either side of the cut.
      await codedAt(db, ada.id, earlierBy(7 * DAY + 3 * HOUR), 50); // before the board, but yesterday's
      await codedAt(db, ada.id, earlierBy(7 * DAY - 3 * HOUR), 20); // in both windows
      await codedAt(db, linus.id, earlierBy(DAY + 3 * HOUR), 30); // before the comparison point
      await codedAt(db, linus.id, earlierBy(DAY - 3 * HOUR), 15); // after it

      const board = await getLeaderboard(db, "week", now);

      expect(board.entries.map((e) => [e.username, e.totalSeconds, e.previousRank])).toEqual([
        ["linus", 45 * 60, 2], // 30 minutes yesterday, behind ada's 70
        ["ada", 20 * 60, 1],
      ]);
    });
  }

  it("is exact at midnight UTC, where every partial day is empty", async () => {
    // At 00:00 the 7-day board's first day and the earlier window's last day are cut at their
    // own midnight, so whole days from daily_stats are the whole answer.
    const now = new Date("2026-11-16T00:00:00.000Z");
    const ada = await createUser(db, "ada");
    const linus = await createUser(db, "linus");
    await codedAt(db, ada.id, "2026-11-09T00:00:00.000Z", 45); // the board's first minute
    await codedAt(db, linus.id, "2026-11-08T23:30:00.000Z", 30); // just before it: the earlier window's only
    await codedAt(db, linus.id, "2026-11-15T12:00:00.000Z", 30); // after the comparison point

    const board = await getLeaderboard(db, "week", now);

    expect(board.entries.map((e) => [e.username, e.totalSeconds, e.previousRank])).toEqual([
      ["ada", 45 * 60, 1],
      ["linus", 30 * 60, 2],
    ]);
  });

  it("counts a session starting exactly at the comparison point as after it", async () => {
    const ada = await createUser(db, "ada");
    const linus = await createUser(db, "linus");
    await codedAt(db, ada.id, ago(3 * DAY), 30);
    await codedAt(db, linus.id, ago(DAY), 45); // starts at 12:00 yesterday, the comparison point

    expect(await movement("week")).toEqual([
      ["linus", 1, null],
      ["ada", 2, 1],
    ]);
  });

  it("leaves out someone whose only time on the first day came before the window", async () => {
    // At 06:00 the first day is read as its total minus the part before the cut, which nets to 0.
    const now = new Date("2026-11-16T06:00:00.000Z");
    const ada = await createUser(db, "ada");
    const linus = await createUser(db, "linus");
    await codedAt(db, ada.id, "2026-11-09T02:00:00.000Z", 60);
    await codedAt(db, linus.id, "2026-11-12T10:00:00.000Z", 30);

    const board = await getLeaderboard(db, "week", now);

    expect(board.entries.map((e) => e.username)).toEqual(["linus"]);
  });
});
