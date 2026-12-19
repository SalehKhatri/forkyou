# 0023: Data and speed: Postgres only, the daily rollup, recomputed ranks

**Status:** accepted · **Date:** 2026-12-19 · **Area:** data · Merges ADR 0003, ADR 0006 and ADR 0016

## Context

ForkYou 1.x buffered sessions in Redis and flushed them to Postgres on a cron. That caused lost
data under concurrent syncs, an O(N) `KEYS` scan and a second datastore to run, for a write rate
Postgres handles easily (editors batch every 60 s). Later, a load test with 2,000 users and 2.4M
sessions put the leaderboard query at 400–550 ms, growing with every session stored. The board also
needed rank movement (▲3, "You passed linus") without a new table or job.

## Decisions

1. **Postgres is the only datastore: no Redis, queues or new rollup tables without a measured
   need,** recorded in `docs/performance.md`. Each upload batch is written in one transaction.
   Presence lives in columns on `users`.
2. **`daily_stats(user_id, day, language, seconds)` rolls sessions up by the UTC day a session
   started.** Projects aren't in it; a per-project or per-editor board would extend the key.
3. **`ingestSessions` keeps `daily_stats` equal to the sum of `coding_sessions`.** It upserts in
   the same transaction, under the per-user advisory lock, from the rows the insert returned, so
   duplicates and rejected sessions never touch it. Anything else that changes stored sessions runs
   `db:rebuild-rollups` (`rebuildDailyStats`) afterwards.
4. **The leaderboard reads whole days from `daily_stats` and partial days from raw sessions.** A
   partial day is read on its shorter side: the sessions inside the window, or the day's total
   minus those outside it. Totals equal a sum over every session; tests check the window edges.
5. **Personal stats stay on `coding_sessions`.** They bucket by the viewer's time zone, which a
   UTC rollup can't do exactly, and the `(user_id, started_at)` index keeps them fast. The
   `started_at` index serves the raw partial-day reads in D4.
6. **The API caches each board for 30 s in process (`TtlCache`); the web keeps no copy.** Callers
   get the stale copy while one refresh runs; all ranges warm at startup. Saving a row or settings,
   deleting an account, and a staff hide or show clear it. The web fetches the board
   `cache: "no-store"`. Responses say `public, max-age=30`, so a browser may keep one 30 s.
7. **The earlier rank is recomputed, never stored.** Windows roll, so the rank at the comparison
   point is the same ranking over the window ending then. One query ranks both windows in one pass
   over `daily_stats`, with the board's rules (hidden accounts left out) and the full order
   `row_number() over (order by total desc, username)`, inside the cached refresh.
8. **Each board compares with the point that means something:** the 24-hour board with 1 hour ago
   ("in the last hour"), the 7- and 30-day boards with 24 hours ago ("since yesterday"). The
   offsets live once in `packages/shared`.
9. **Each `GET /v1/leaderboard` entry carries an optional `previousRank`** with three meanings: a
   number (your place among everyone visible then, possibly above 100: #140 → #90 shows ▲50);
   `null` (no time in the earlier window: "NEW"); missing (unknown, e.g. an older API: show
   nothing). Only the 100 people on the current board keep their earlier rank.
10. **Passing someone is named only on the board.** Your spot says "You passed linus" when you
    moved up (you had an earlier rank, now better), linus is on the board below you, and his
    earlier rank was better than yours; if several fit, the one closest below you. Elsewhere
    movement is unnamed ("Up 3 places since yesterday"); share cards stay as
    [ADR 0010](0010-share-cards.md) says.
11. **Movement is the rank's own detail, not a column.** Up is an amber arrow and number
    (`text-win-text` on light surfaces, `text-win` on the LED board); down is muted, never red; no
    change shows nothing; `null` shows a small "NEW" tag. Each has screen-reader text ("Up 3 since
    yesterday"). The drawing is in `docs/brand.md`, built from the real `previousRank` only.

## Why

- **One datastore, one source of truth, transactional ingestion.** Redis would only earn its place
  if several API instances needed a shared cache, or presence writes became significant.
- **The cache is per instance.** With several API instances, boards may differ for up to 30 s.
  Acceptable. A second cache in the web app would hide row saves and staff hides for another 30 s,
  so there is none.
- **The rollup made the board cheap.** Month 550 → 49 ms, week 400 → 19 ms on the same data; its
  cost grows with users × active days × languages, not sessions. The price: one small upsert per
  upload, about 42 MB per 2.4M sessions, and a second place that encodes "what counts". Rolling the
  API back past the rollup and forward again leaves sessions out of it; `docs/deployment.md` says
  to run `db:rebuild-rollups` then.
- **The shorter-side read depends on the rollup being exact.** If `daily_stats` ever drifts, both
  the board and `previousRank` are wrong until a rebuild.
- **Recomputing beats a snapshot table.** No new table, job, write path or migration, and the
  earlier rank can't disagree with the data. Refreshes cost up to about 95 ms at noon UTC, when
  partial days are largest; cached requests pay nothing, but the first one after a clear waits. If
  this becomes the slow part, a snapshot table is the fallback and needs a new ADR.
- **Late uploads move the past.** Editors may upload up to 7 days late, so an arrow can change
  after the fact. That's the honest version.
- **Moderation isn't movement.** Both rankings use who is hidden now: a hide moves those below up
  in both, so their arrows don't change, and an unhidden person returns with an earlier rank, not
  "NEW".
- **Nothing new is collected or exposed:** anyone could already see the board at both moments.
  `docs/brand.md` allows naming people only on the board itself.
- **The web must not read a missing `previousRank` as `null`:** the API and web deploy separately.
  The field is additive, so shipped extensions are unaffected.
- **Rank badges are a different question.** They re-rank finished UTC weeks
  ([ADR 0026](0026-badges-rows-and-time-zone.md)). A live ticker, "someone passed you"
  notifications and history beyond one comparison point are out of scope; the last needs storage.
