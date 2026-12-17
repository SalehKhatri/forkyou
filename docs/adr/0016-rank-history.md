# 0016: Rank movement, recomputed rather than stored

**Status:** accepted · **Date:** 2026-12-16 · Builds on [ADR 0006](0006-daily-stats-rollup.md)

## Context

The board shows where everyone is, never how they got there. #42 asks for the movement the
designs show: arrows beside each rank (▲3, ▼1) and the moment you overtake someone, in Ember's
voice from `docs/brand.md`: "You passed linus. You're #11 this week."

Nothing records a rank today. The board's rank is a row's position in a query over rolling
windows (the last 24 hours, 7 days or 30 days), recomputed on each cache refresh. The weekly rank
badges (ADR 0014) re-rank finished weeks from `daily_stats` and store only the badges they award.
The issue suggested a `leaderboard_snapshots` table written once a day, but ADR 0003 and ADR 0006
ask for a measured need before another rollup table or write path, and there isn't one.

Three questions decide the design:

- **Movement since when?** A comparison point has to mean something for each board.
- **Where does the earlier rank come from?** Stored, or worked out again.
- **Who can be named?** `docs/brand.md` says to "never compare anyone to a named person except on
  the leaderboard itself".

## Decision

**The earlier rank is recomputed, not stored.** Because the windows roll, "your rank 24 hours
ago" is the same ranking over the same window ending 24 hours earlier. The API works it out from
`daily_stats` and `coding_sessions` with the board's own rules (hidden accounts left out), so
there's no new table, job or write path, and the earlier rank can never disagree with the data.
Both moments are ranked the same way, `row_number() over (order by total desc, username)`. Today
the board cuts its top 100 before breaking ties by username, so who gets the last place in a tie
is arbitrary; ranking both moments with the full order fixes that too.

**Each board compares with the point that means something:**

| Board         | Compared with | Shown as           |
| ------------- | ------------- | ------------------ |
| Last 24 hours | 1 hour ago    | "in the last hour" |
| Last 7 days   | 24 hours ago  | "since yesterday"  |
| Last 30 days  | 24 hours ago  | "since yesterday"  |

Comparing the 24-hour board with 24 hours earlier would set two different days against each
other, so it uses the last hour instead, which keeps the default board feeling live. The
offsets are defined once in `packages/shared`, so the API and the web agree on them.

**The leaderboard carries it.** Each entry in `GET /v1/leaderboard` gains `previousRank`, with three
meanings a client must keep apart:

- a number: the person's place among everyone at the comparison point. It can be above 100:
  someone climbing from #140 to #90 shows ▲50;
- `null`: they had no time in the earlier window, so they're new to the board ("NEW");
- missing: unknown, for example a response from an API that predates this field. Show nothing.

The field is additive and optional, so shipped extensions and older clients are unaffected. The
API and the web deploy separately, so the web must not treat a missing field as `null`.

- The earlier ranking covers every visible user, not just the top 100, so a climber from outside
  the board still gets a number. Only the ranks of the 100 people on the current board are kept.
- It runs inside the cached refresh (the 30-second cache from ADR 0003), so requests served from
  the cache pay nothing extra. The first request after the cache is cleared (a settings or row
  change, a deleted account, a staff hide or unhide) waits for the refresh, which now runs two
  queries.
- The window ending at the comparison point needs an end bound the board's query doesn't have:
  whole days strictly between its first and last UTC day come from `daily_stats`, and the partial
  first and last days from `coding_sessions`, bucketed by start time as everywhere else. The 24-hour
  board's earlier window spans two neighbouring UTC days with nothing whole between them, so it
  reads only `coding_sessions`.

**Passing someone is named only on the board.** Your spot on the leaderboard says "You passed
linus" when all of these hold:

- you moved up: you had an earlier rank and it was worse than today's. Someone falling below you
  while you also dropped isn't a pass, and someone new (`null`) hasn't passed anyone yet;
- linus is on the current board, below you, and his earlier rank was better than yours. Only the
  100 people on the board have earlier ranks, so only they can be named;
- if several fit, it names the one now closest below you.

Everywhere else movement is unnamed: the dashboard's "Rank this week" tile says "Up 3 places
since yesterday". Share cards stay as they are, with only your own numbers (ADR 0010).

**How it looks.** Movement is the rank's own detail, not a new column:

- up is an amber arrow with the number, the colour of wins, in `text-win-text` on light surfaces
  (plain `win` doesn't reach 4.5:1 as text there) and `text-win` on the dark LED board;
- down is a muted arrow, never red: dropping a place isn't a failure;
- no change shows nothing, and a `null` earlier rank shows a small "NEW" tag;
- each carries text for screen readers ("Up 3 since yesterday").

The exact drawing goes in `docs/brand.md` → The board when the web part is built.

## Consequences

- **Late uploads move the past.** Editors may upload up to 7 days late (offline queues), so the
  earlier rank reflects what really happened, not what the board showed at the time. A late upload
  can change someone's arrow after the fact. That's the honest version, and fine for a rank arrow.
- **Moderation doesn't show up as movement.** Both rankings use who is hidden now (ADR 0007), since
  nothing records who was hidden before. When staff hide someone, the people below move up a place
  in both rankings, so their arrows don't change; when someone is unhidden, they return with an
  earlier rank too, not as "NEW". That's the right outcome: moderation isn't something anyone did.
- **Load:** one more ranking query per board per refresh, over every visible user rather than the
  top 100, and reading more raw sessions than the board does. At the 2,000-user benchmark
  (`docs/performance.md`):
  - the 7- and 30-day earlier windows read up to a day of raw sessions beyond the board's 19 ms and
    49 ms queries;
  - the 24-hour earlier window reads a full day of raw sessions, which measured 15 ms before the
    rollup existed, against the 24-hour board's 3.5 ms.

  The `(started_at)` index covers the raw reads. Measure it with the load test and record it in
  `docs/performance.md`. If it ever becomes the slow part, a snapshot table is the fallback, and
  needs a new ADR.
- **Contract:** `previousRank` on leaderboard entries, with its three meanings, and the comparison
  offsets in `packages/shared`, documented in `docs/api.md`. No schema change and no migration.
- **Nothing new is collected or exposed:** anyone could already see the board at both moments.
- **The web:**
  - `BoardRow` draws the arrow or "NEW" next to the rank;
  - your spot gains the "You passed …" line and Ember's line for it;
  - the dashboard's "Rank this week" tile says how far you moved, unnamed;
  - all of it built from the real `previousRank`, never made up.
- **Rank badges are unchanged:** they rank finished UTC weeks (ADR 0014), a different question
  from movement on a rolling board.
- **Not in scope:** a live ticker of moves, notifications when someone passes you, and history
  beyond the one comparison point. Each would need its own decision, and the last would need
  storage.
