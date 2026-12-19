# Performance

Load-test results for the API, newest last. Each run says what changed, so later runs can be
compared with earlier ones. How to rerun: [`apps/api/scripts/load/`](../apps/api/scripts/load/README.md).

## Setup

- **Data:** 2,000 users with 30 days of sessions (2.37 million rows, 550 MB with indexes), from
  `seed.sql`.
- **Machine:** Docker on a laptop, with limits roughly like a small VPS: API 1 CPU / 1 GB, Postgres
  1 CPU / 2 GB (default Postgres settings, so 128 MB `shared_buffers`).
- **Traffic** (`run.ts`): each simulated editor sends presence every 60 s and uploads 1–2 sessions
  every 3–5 minutes, each followed by a status-bar request (`/v1/me/stats?range=7d` until
  2026-11-20, `/v1/me/today` since). The web side requests the
  leaderboard (random range) and the online list at fixed rates. 800 clients ≈ 800 people coding at
  the same time, about 23 requests per second.
- Since 2026-12-18 the seed also has login sessions, friendships and switched-off profiles, and the
  web side requests friends boards and profiles at fixed rates (`FRIENDS_RPS`, `PROFILE_RPS`), so
  friends traffic competes with editors for the database, as it will in production.
- `SPEED=5` multiplies every client's rate by 5, approximating 4,000 people coding at once.

Latencies are measured by the load generator, so they include the network hop to the container.

## 2026-11-17 · Baseline (before caching changes)

### Query cost with 2.37 million sessions

| Query                          | Time           |
| ------------------------------ | -------------- |
| Leaderboard, day (uncached)    | 15 ms          |
| Leaderboard, week (uncached)   | 400 ms         |
| Leaderboard, month (uncached)  | 550 ms         |
| Leaderboard, any range, cached | 1–3 ms         |
| Stats 7d / 30d / 365d          | 35 / 6 / 14 ms |
| Online list                    | 2.5 ms         |

The week and month leaderboards aggregate every session in the window (a parallel scan of ~2.4M
rows, most of it read from disk). Their cost grows with the number of sessions. Personal stats use
the `(user_id, started_at)` index and stay fast.

### 800 clients, 10 minutes

13,796 requests, no errors.

| Endpoint                | n     | p50     | p95    | p99        | max          |
| ----------------------- | ----- | ------- | ------ | ---------- | ------------ |
| POST /v1/presence       | 7,999 | 7.6 ms  | 11 ms  | 24 ms      | 116 ms       |
| POST /v1/sessions       | 2,000 | 11.6 ms | 17 ms  | 45 ms      | 98 ms        |
| GET /v1/me/stats        | 1,999 | 5.3 ms  | 8 ms   | 12 ms      | 68 ms        |
| GET /v1/presence/online | 600   | 5.9 ms  | 8 ms   | 22 ms      | 53 ms        |
| GET /v1/leaderboard     | 1,198 | 3.5 ms  | 8.6 ms | **622 ms** | **1,616 ms** |

| Container | CPU avg | CPU peak | Memory         |
| --------- | ------- | -------- | -------------- |
| API       | 7%      | 16%      | 161 MB of 1 GB |
| Postgres  | 7%      | 48%      | 362 MB of 2 GB |

Everything except the leaderboard is fast with lots of headroom. Leaderboard requests that arrive
when the 30 s cache expires wait for the query (450–750 ms); when several arrive together they run
the query several times at once and wait up to 1.6 s.

### 5× (≈ 4,000 concurrent users), 5 minutes: collapse

|                        |                                        |
| ---------------------- | -------------------------------------- |
| Requests completed     | 1,213 (≈ 35,000 expected)              |
| Latency, all endpoints | p50 60–80 **seconds**, max ≈ 5 minutes |
| Postgres CPU           | 99.7% average                          |
| API CPU                | 6%                                     |

At 10 leaderboard requests per second, every request that arrived while the cache was refreshing
started its own copy of the 550 ms query. The copies competed for the CPU and ran slower, so more
piled up. They held all 10 database connections, and uploads, presence and stats queued behind
them. Fifteen copies were still running after the test ended. The extension traffic itself never
got a fair test.

This is the failure behind "the leaderboard takes forever": a slow query plus a cache that lets
concurrent requests run it in parallel.

## 2026-11-17 · Layer 1: leaderboard requests never wait for the query

`TtlCache` now serves the stale copy while one background refresh runs, shares a single load
between concurrent requests, and the API warms every range at startup. The query itself is
unchanged (still ~550 ms for the month).

### 800 clients, 10 minutes

13,842 requests, no errors.

| Endpoint                | n     | p50     | p95    | p99       | max       |
| ----------------------- | ----- | ------- | ------ | --------- | --------- |
| POST /v1/presence       | 8,000 | 7.4 ms  | 12 ms  | 32 ms     | 128 ms    |
| POST /v1/sessions       | 2,022 | 11.5 ms | 18 ms  | 37 ms     | 108 ms    |
| GET /v1/me/stats        | 2,022 | 5.4 ms  | 9 ms   | 12 ms     | 86 ms     |
| GET /v1/presence/online | 600   | 5.8 ms  | 9 ms   | 32 ms     | 58 ms     |
| GET /v1/leaderboard     | 1,198 | 3.3 ms  | 5.4 ms | **10 ms** | **36 ms** |

| Container | CPU avg | CPU peak | Memory         |
| --------- | ------- | -------- | -------------- |
| API       | 7%      | 22%      | 152 MB of 1 GB |
| Postgres  | 9%      | 53%      | 364 MB of 2 GB |

Leaderboard p99 went from 622 ms to 10 ms (max 1.6 s → 36 ms). The Postgres CPU peaks are the
background refreshes, which no request waits for.

### 5× (≈ 4,000 concurrent users), 5 minutes

34,444 requests (≈ 115 per second), no errors.

| Endpoint                | n      | p50    | p95    | p99   | max    |
| ----------------------- | ------ | ------ | ------ | ----- | ------ |
| POST /v1/presence       | 19,993 | 5.5 ms | 16 ms  | 39 ms | 204 ms |
| POST /v1/sessions       | 4,990  | 7.1 ms | 17 ms  | 52 ms | 226 ms |
| GET /v1/me/stats        | 4,990  | 3.3 ms | 7 ms   | 14 ms | 145 ms |
| GET /v1/presence/online | 1,494  | 3.7 ms | 9 ms   | 36 ms | 80 ms  |
| GET /v1/leaderboard     | 2,977  | 1.8 ms | 4.5 ms | 10 ms | 100 ms |

| Container | CPU avg | CPU peak | Memory         |
| --------- | ------- | -------- | -------------- |
| API       | 16%     | 25%      | 157 MB of 1 GB |
| Postgres  | 15%     | 44%      | 370 MB of 2 GB |

The same load that collapsed the baseline now runs with every endpoint under 52 ms at p99 and both
containers averaging under a fifth of a CPU. The leaderboard query still costs ~550 ms each time it
refreshes and grows with the number of sessions; Layer 2 addresses that.

## 2026-11-17 · Layer 2: daily_stats rollup ([ADR 0023](adr/0023-data-and-speed.md))

The leaderboard reads whole days from `daily_stats` (seconds per user, UTC day and language) and
only the window's partial first day from raw sessions. The backfill migration turned 2.37M
sessions into 336k rollup rows (42 MB) in seconds; the rollup's total matched the sessions' total
exactly.

### Query cost (uncached, best of 5, measured in Postgres)

| Range | Before (raw sessions) | After (rollup) |
| ----- | --------------------- | -------------- |
| Day   | 15 ms                 | 3.5 ms         |
| Week  | 400 ms                | 19 ms          |
| Month | 550 ms                | 49 ms          |

### 800 clients, 10 minutes

13,805 requests, no errors.

| Endpoint                | n     | p50     | p95    | p99   | max    |
| ----------------------- | ----- | ------- | ------ | ----- | ------ |
| POST /v1/presence       | 7,999 | 7.6 ms  | 12 ms  | 19 ms | 123 ms |
| POST /v1/sessions       | 2,004 | 12.2 ms | 18 ms  | 29 ms | 139 ms |
| GET /v1/me/stats        | 2,004 | 5.5 ms  | 9 ms   | 12 ms | 88 ms  |
| GET /v1/presence/online | 600   | 6.2 ms  | 10 ms  | 21 ms | 80 ms  |
| GET /v1/leaderboard     | 1,198 | 3.5 ms  | 5.6 ms | 10 ms | 62 ms  |

| Container | CPU avg | CPU peak | Memory         |
| --------- | ------- | -------- | -------------- |
| API       | 8%      | 17%      | 152 MB of 1 GB |
| Postgres  | 5%      | 12%      | 344 MB of 2 GB |

### 5× (≈ 4,000 concurrent users), 5 minutes

34,428 requests (≈ 115 per second), no errors.

| Endpoint                | n      | p50    | p95    | p99    | max    |
| ----------------------- | ------ | ------ | ------ | ------ | ------ |
| POST /v1/presence       | 19,983 | 5.2 ms | 13 ms  | 20 ms  | 312 ms |
| POST /v1/sessions       | 4,987  | 6.9 ms | 14 ms  | 20 ms  | 155 ms |
| GET /v1/me/stats        | 4,987  | 3.0 ms | 6 ms   | 9 ms   | 46 ms  |
| GET /v1/presence/online | 1,494  | 3.4 ms | 7 ms   | 10 ms  | 151 ms |
| GET /v1/leaderboard     | 2,977  | 1.7 ms | 4.1 ms | 6.7 ms | 108 ms |

| Container | CPU avg | CPU peak | Memory         |
| --------- | ------- | -------- | -------------- |
| API       | 16%     | 26%      | 157 MB of 1 GB |
| Postgres  | 14%     | 20%      | 355 MB of 2 GB |

The Postgres CPU peaks from leaderboard refreshes are gone (53% → 12% at 800 clients, 44% → 20%
at 5×). The extra rollup write per upload doesn't show: upload p99 is 20–29 ms.

## 2026-11-20 · Status bar moves to `/v1/me/today`

Richer personal stats (heatmap, all-time streak, highlights, editors, lines) made
`/v1/me/stats` heavier. The extension was asking for it after every upload but only shows today's
total, so it now asks `/v1/me/today` instead: one indexed sum over today's sessions. The full
stats are left to the dashboard.

### One heavy user: a year at 6 h/day (32,850 sessions), 40 warm requests

| Request                                     | p50    | p95    |
| ------------------------------------------- | ------ | ------ |
| `/v1/me/today`                              | 2.9 ms | 5.2 ms |
| `/v1/me/stats?range=7d` with the new fields | 17 ms  | 19 ms  |
| `/v1/me/stats?range=30d`                    | 40 ms  | 80 ms  |
| `/v1/me/stats?range=365d`                   | 190 ms | 284 ms |

At 7 days, about 15 ms of that is the all-time streak scan, which grows with every user's history.
At 365 days, the heatmap (64 ms in Postgres) and the daily series (28 ms) dominate. Reading the
sessions once in a single statement only brought the 365-day database time from about 140 to
100 ms, because the cost is the per-session time-zone maths. That's acceptable for a dashboard
tab, so there's no rollup for it (ADR 0023).

With the `project` and `language` filters (same user, one of 12 projects and 6 languages), the
heavy figures only aggregate the matching sessions, so filtered requests are cheaper:

| Request (`range=365d`)            | p50    | p95    |
| --------------------------------- | ------ | ------ |
| no filter                         | 192 ms | 285 ms |
| `project=project-3`               | 40 ms  | 62 ms  |
| `language=rust`                   | 40 ms  | 91 ms  |
| `project=project-3&language=rust` | 22 ms  | 55 ms  |

### 800 clients, 10 minutes

13,761 requests, no errors. CPU and memory weren't recorded for this run.

| Endpoint                | n     | p50     | p95    | p99    | max    |
| ----------------------- | ----- | ------- | ------ | ------ | ------ |
| POST /v1/presence       | 7,999 | 7.5 ms  | 11 ms  | 15 ms  | 117 ms |
| POST /v1/sessions       | 1,982 | 13.0 ms | 20 ms  | 30 ms  | 150 ms |
| GET /v1/me/today        | 1,982 | 4.0 ms  | 6.1 ms | 7.9 ms | 69 ms  |
| GET /v1/presence/online | 600   | 5.9 ms  | 8.4 ms | 14 ms  | 63 ms  |
| GET /v1/leaderboard     | 1,198 | 3.4 ms  | 5.0 ms | 7.0 ms | 36 ms  |

The status-bar request is cheaper than before (p50 5.5 → 4.0 ms, p99 12 → 7.9 ms), and the other
endpoints match the Layer 2 run.

## 2026-11-21 · Staff overview (`GET /v1/staff/overview`)

The overview aggregates the whole service, so each figure was measured on its own against the
2.37M-session data (warm, in Postgres) before choosing how to compute it:

| Figure                                     | Time       | Source                          |
| ------------------------------------------ | ---------- | ------------------------------- |
| Users, sign-ups per day                    | < 1 ms     | `users`                         |
| Active users today / 7 days / 30 days      | 140 ms     | `daily_stats`                   |
| Seconds and active users per day (30 days) | 50 ms      | `daily_stats`                   |
| Language mix (30 days)                     | 110 ms     | `daily_stats`                   |
| Editor mix (30 days)                       | 1,000 ms   | raw sessions (no rollup column) |
| Editor mix (7 days)                        | 100–250 ms | raw sessions                    |
| Sessions per day (30 days)                 | 390 ms     | raw sessions                    |

Sessions per day was left out (seconds and active users per day answer the same question), and the
editor mix covers 7 days. The API caches the result for a minute and serves the stale copy while it
refreshes. Over HTTP, the first request after the API starts took 1.5 s, which includes opening
database connections; after that, p50 5.2 ms and p95 8.3 ms.

## 2026-11-21 · Staff review queue (`GET /v1/staff/review-queue`)

The "no breaks" flag finds unbroken stretches with a window function over every session of the
last 7 days; "sudden jump" reads the `daily_stats` rollup. Measured on the load-test data (warm,
in Postgres):

| Flag        | Time       | Rows                              |
| ----------- | ---------- | --------------------------------- |
| no breaks   | 470–610 ms | 260k sessions in the 7-day window |
| sudden jump | 65–75 ms   | `daily_stats`, 4 weeks            |

A full week at the load test's rate is about 560k sessions, so "no breaks" could approach a second.
That's why the result is cached for a minute and served stale while it refreshes, like the overview.
Over HTTP: first request 0.25 s (after the data had aged out of part of the window), then p50
2.2 ms and p95 3.4 ms.

## 2026-12-04 · The profile page (`/dashboard`)

The rebuilt profile page (#59) with lots of data: the load-test seed (2,000 users, 30 days, 3.06
million sessions in all) plus one heavy user with a year at 6 h/day (32,760 sessions, 8 languages,
12 projects, 2 editors). The API, Postgres and the web app's production image ran in the throwaway
stack with the usual limits (1 CPU each; the web container 1 CPU / 1 GB). Times are medians of 5
page loads in headless Chrome, signed in, warm; stats in `Europe/Berlin`.

### What the page asks the API for

| Request (made by)                                       | Heavy user p50 / p95 | Typical user p50 / p95 | Size   |
| ------------------------------------------------------- | -------------------- | ---------------------- | ------ |
| `/v1/me` (server, header and page)                      | 1.0 / 2.4 ms         | 0.8 / 3.9 ms           | 0.2 KB |
| `/v1/keys` (server)                                     | 1.0 / 1.8 ms         | 1.0 / 2.0 ms           | 0.1 KB |
| `/v1/leaderboard?range=week` (server, cached 30 s)      | 0.5 / 0.9 ms         | 0.5 / 1.1 ms           | 11 KB  |
| `/v1/me/stats?range=7d` (browser)                       | 17 / 49 ms           | 2.5 / 3.2 ms           | 1.8 KB |
| `/v1/me/stats?range=30d` (browser, on opening the tab)  | 81 / 107 ms          | 13 / 52 ms             | 2.7 KB |
| `/v1/me/stats?range=365d` (browser, on opening the tab) | 200 / 302 ms         | 22 / 26 ms             | 15 KB  |

### What the user waits for

| Moment                                        | Heavy, fast CPU | Heavy, CPU 4× slower | Typical, fast CPU | Typical, CPU 4× slower |
| --------------------------------------------- | --------------- | -------------------- | ----------------- | ---------------------- |
| First byte of the page (server render)        | 32 ms           | 24 ms                | 27 ms             | 22 ms                  |
| Charts on screen (stats loaded and drawn)     | 118 ms          | 272 ms               | 72 ms             | 270 ms                 |
| Open 30 days (fetch + draw)                   | 115 ms          | 130 ms               | 65 ms             | 113 ms                 |
| Open Year (fetch + draw)                      | 335 ms          | 299 ms               | 49 ms             | 116 ms                 |
| Back to 7 days (already loaded: drawing only) | 15 ms           | 43 ms                | 17 ms             | 43 ms                  |
| Pick a row in "Day by day"                    | 15 ms           | 19 ms                | 15 ms             | 20 ms                  |
| Longest main-thread task                      | none over 50 ms | 55 ms                | none over 50 ms   | 54 ms                  |

The page's JavaScript is 215 KB over the wire. "4× slower" is Chrome's CPU throttling, checked
against a fixed busy loop (headless Chrome's 8× setting gave 4× here).

**Conclusions:**

- Drawing is cheap: every chart from cached stats takes one or two frames, even on a slow CPU, and
  picking a row is a single frame. The client-side work (light counts, pages, heatmap shades, the
  streak track, Ember's lines) never shows up as a cost.
- The wait is the API, and only for heavy users: their Year tab spends about 200 ms in
  `/v1/me/stats?range=365d` (the heatmap and daily series, as measured on 2026-11-20). It's under a
  third of a second and only on opening that tab, so there's still no rollup for it (ADR 0023).
- The first view always waits for the browser's stats request after the page loads, because the
  server doesn't know the time zone. [#88](https://github.com/SalehKhatri/forkyou/issues/88) would
  remove that round trip; #89, #90 and #91 are smaller savings.

## 2026-12-05 · Staff account search and case-insensitive usernames

`GET /v1/staff/users` searches usernames ignoring case, and every staff route now matches
`:username` with `lower(username) = lower($1)`. Neither can use the unique index on `username`, so
they scan `users`. Measured in Postgres with 100,000 made-up users (50 times the load test's
2,000), warm, inside a transaction that was rolled back:

| Query                                            | Plan              | Time    |
| ------------------------------------------------ | ----------------- | ------- |
| One account by name, any case                    | Seq Scan          | 6.2 ms  |
| Search, `q=ev5555` (contains, starts-with first) | Seq Scan          | 7.0 ms  |
| Most recently seen, no `q`                       | Parallel Seq Scan | 12.2 ms |

Only staff call these, a handful of times a minute at most, so there's no index for them. If
accounts grow far past this, an index on `lower(username)` brings the lookup back under a
millisecond, and one on `last_seen_at` the no-query list.

## 2026-12-08 · Badges awarded after each upload ([ADR 0026](adr/0026-badges-rows-and-time-zone.md))

After storing an upload, `POST /v1/sessions` now awards the badges it earned. Each rule runs only
when the new sessions could change it. The rules on local days (streaks, Perfect week, Weekend
warrior, Comeback, Anniversary) read the user's sessions in their time zone, but only on the first
upload of a new local day. Night owl and Early bird recount only when an upload takes a night or
morning past the hour.

### One heavy user: a year at 6 h/day (32,760 sessions), nothing earned yet

The worst case: no badges stored, so no rule is skipped. Time spent on badges after the upload
(10 runs after 2 warm-ups), measured from the host:

| Upload                                       | p50    | max    |
| -------------------------------------------- | ------ | ------ |
| A day already active, at midday              | 4.6 ms | 5.4 ms |
| A day already active, at 01:00               | 9.5 ms | 14 ms  |
| The first of a new day, at midday            | 17 ms  | 23 ms  |
| The first of a new day, at 01:00             | 18 ms  | 21 ms  |
| Backfill of this one user (`awardAllBadges`) | 107 ms | 180 ms |

Before the night and morning trigger, every night-time upload recounted all of the user's nights:
70 ms at p50 for this user.

### Backfill

`db:award-badges` over the seed's 2,001 users (2.4 million sessions) awarded 14,014 tiers in 16 s.

### 800 clients, 10 minutes, after the backfill

13,804 requests, no errors. CPU and memory weren't recorded for this run.

| Endpoint                | n     | p50     | p95    | p99    | max    |
| ----------------------- | ----- | ------- | ------ | ------ | ------ |
| POST /v1/presence       | 8,000 | 8.2 ms  | 12 ms  | 17 ms  | 236 ms |
| POST /v1/sessions       | 2,003 | 19.8 ms | 27 ms  | 37 ms  | 365 ms |
| GET /v1/me/today        | 2,003 | 3.4 ms  | 5.5 ms | 7.5 ms | 38 ms  |
| GET /v1/presence/online | 600   | 6.1 ms  | 9.0 ms | 17 ms  | 38 ms  |
| GET /v1/leaderboard     | 1,198 | 3.6 ms  | 5.5 ms | 9.2 ms | 103 ms |

Uploads take about 7 ms longer at p50 than in the `/me/today` run (13.0 → 19.8 ms, p99 30 → 37 ms),
which is the badge checks, and the other endpoints are unchanged. The seed's users have 30 days of
history, so most of the first uploads of the run were a user's first of the day: this is close to
the busiest case. One spike near the end (365 ms) hit presence, the leaderboard and uploads at the
same moment, so it was the machine, not one endpoint.

## 2026-12-08 · Rank badges

The rank badges come from ranking every finished UTC calendar week from `daily_stats`
(`awardRankBadges`). Measured on the throwaway Postgres (1 CPU, 2 GB) with 10,000 made-up users and
a year of `daily_stats` each: 3.64 million rows, five times the users of the load test and twelve
times its history.

| Run                                  | Time  |
| ------------------------------------ | ----- |
| First (cold), awarding 717 tiers     | 3.7 s |
| Warm, awarding the same 717 again    | 2.9 s |
| Warm, with everything already stored | 2.8 s |

That's too slow to sit in front of a request, so no request waits for it. The API ranks in the
background every hour and serves the previous ranking meanwhile, which costs well under 0.1% of a
CPU at this size. It grows with users × days of history, so it's the thing to watch as history
builds up. If it gets slow, rank only the week that just ended and keep the counts.

## 2026-12-08 · `GET /v1/me/badges`

It measures every rule at once, with the same queries as the backfill for one user: about 110 ms
at p50 for a year at 6 h/day (above), plus one read of `user_badges`. Rank progress comes from the
cached standings, so it adds no query. The profile will ask for it once per visit, beside
`/v1/me/stats`.

## 2026-12-08 · Row styles on the leaderboard ([ADR 0026](adr/0026-badges-rows-and-time-zone.md))

Leaderboard entries now carry each user's style, title and pinned badges. The style and title come
with the `users` row the query already joins. The pins' tiers take one more query over the 100
users on the board. Measured on the throwaway Postgres with the load-test seed (2,000 users,
2.4 million sessions, badges backfilled), every user with three pins, 20 warm runs:

| Range | Refresh p50 | Of which, the pins query |
| ----- | ----------- | ------------------------ |
| day   | 36 ms       | 2.1 ms                   |
| week  | 38 ms       | 1.8 ms                   |
| month | 87 ms       | 1.6 ms                   |

The refresh runs behind the 30-second cache (Layer 1 above), so requests don't wait for it, and
the extra 2 ms is about 5% of the cheapest refresh. Each entry grows by its three fields, at most a
few hundred bytes per board.

## 2026-12-08 · Share cards (`/share/card`, [ADR 0010](adr/0010-share-cards.md))

Each card is rendered by `next/og` on the web server when someone asks for it. Measured from the
host against the web's Docker image (1 CPU, 1 GB), 10 warm renders after 2 warm-ups, including the
API calls for the user's stats and the board:

| Card                            | p50    | max    |
| ------------------------------- | ------ | ------ |
| This week, square, Scoreboard   | 922 ms | 966 ms |
| This week, square, Daylight     | 617 ms | 805 ms |
| Rank, wide, Scoreboard          | 160 ms | 208 ms |
| Streak, story, Ember            | 204 ms | 366 ms |
| Streak, square, Scoreboard      | 164 ms | 237 ms |
| Longest day, square, Scoreboard | 335 ms | 400 ms |

The first render after the server starts takes about 2.8 s while the fonts and the renderer load.
The web server used about 430 MB.

What made it fast enough:

- **The LED dot matrix** was first drawn as a CSS gradient tiled every 7 px: about 24,000 tiles,
  which cost 0.9 s on every Scoreboard card. It's now one SVG pattern laid over the card.
- **Not the pixel font's size.** Subsetting Geist Pixel from 787 KB to 197 KB changed nothing, so
  it's kept whole.
- **What's left** on This week is its 112 lights. Their glow is about 0.3 s on Scoreboard, and the
  rows of pixel-font text most of the rest. That's acceptable for a card made on request.

No cache yet (ADR 0010: measure first). If it's needed, cache per user, card, size, style and
day. The share dialog previews the real PNG, so it should wait for one render before asking for
the next.

## 2026-12-16 · Rank movement on the leaderboard ([ADR 0023](adr/0023-data-and-speed.md))

Each refresh now also ranks the same board at its comparison point (an hour earlier for `day`, a
day earlier for `week` and `month`) for the entries' `previousRank`, exactly, without a cache or a
snapshot. Measured on the throwaway stack (Postgres and the API at 1 CPU each) with the load-test
seed, 2,000 users and 2.8 million sessions, session lengths randomised so the totals vary (the
seed alone gives every user the same history, so every board would be one big tie).

**What made the exact version affordable.** The first version ran the earlier ranking as a second
query, which read its partial first and last days from raw sessions: up to 156,000 rows for one
partial day, and 113 / 140 / 139 ms per refresh (day / week / month). Three changes, each kept
exact:

- **Each partial day on its shorter side.** A partial day is read either as the raw sessions
  inside the window or as the day's `daily_stats` total minus the raw sessions outside it, which
  is the same number because `daily_stats` equals the sum of its sessions (ADR 0023). A raw read
  is never more than half a day, and often almost nothing. The board's own query uses it too.
- **One pass for both windows.** The live and earlier windows overlap for all but a day or an
  hour, so one scan of `daily_stats` adds each row to whichever windows its day is in, and one
  query returns the board with every entry's earlier rank.
- **`daily_stats` grouped before the raw rows join it.** Grouped together with them, Postgres
  sorted all 344,000 rows instead of hashing them, and the sort spilled to disk: 170 of 279 ms.

**The refresh, p50 in ms,** 15 to 30 warm runs, `main` → this change. The cost moves with the time
of day: before about 07:00 UTC the cuts fall where there's little activity and the board is
faster than before; at 12:00 every partial day is half a day of raw sessions (the seed's activity
is 09:00 to 16:30 UTC), the worst case.

| UTC   | Last 24 hours | Last 7 days | Last 30 days |
| ----- | ------------- | ----------- | ------------ |
| 00:30 | 38 → 18       | 66 → 31     | 68 → 57      |
| 06:00 | 40 → 21       | 67 → 36     | 67 → 56      |
| 12:00 | 19 → 64       | 45 → 95     | 57 → 72      |
| 18:00 | 9 → 19        | 20 → 33     | 66 → 56      |

These are the reviewer's independent runs; the author's own runs at 06:00, 12:00, 16:00 and 22:00
UTC agreed within a few milliseconds.

**Under load.** `run.ts` against `main` and against this change, each API alone on the same data,
800 clients, p50 / p99 in ms over the whole run, every request a 200 or 204:

| Endpoint                  | 1×, 5 min: `main` | 1×: this change | 5×, 3 min: `main` | 5×: this change |
| ------------------------- | ----------------- | --------------- | ----------------- | --------------- |
| `GET /v1/leaderboard`     | 3.7 / 11.1        | 4.2 / 8.3       | 1.6 / 8.7         | 1.8 / 12.1      |
| `GET /v1/me/today`        | 3.2 / 9.4         | 3.3 / 6.9       | 2.0 / 5.4         | 2.2 / 7.1       |
| `GET /v1/presence/online` | 6.2 / 22.4        | 6.8 / 14.1      | 2.8 / 14.4        | 3.1 / 21.0      |
| `POST /v1/presence`       | 8.1 / 23.9        | 9.1 / 16.2      | 3.6 / 15.7        | 3.9 / 19.5      |
| `POST /v1/sessions`       | 23.3 / 61.4       | 23.1 / 32.8     | 9.8 / 26.0        | 10.2 / 32.6     |

Requests are served from the 30-second cache, so none waits for the refresh: the leaderboard's
p50 stays under 5 ms. At 5× the other endpoints' tails rise by a few milliseconds, the refresh
sharing the database's one CPU with uploads, and nothing fails. The first request after the cache
is cleared (a settings change, a staff hide) waits for one refresh, up to about 95 ms at noon UTC.

**Exactness.** Every `rank`, `previousRank`, total and board size was compared with a brute-force
ranking of the raw sessions: 1,500 entries at five moments by the author, and 2,400 entries at
eight more by the reviewer with their own script, including 00:00, 11:59:59.999, 12:00,
12:00:00.001 and 23:59:59.999 UTC and a day board whose comparison point falls on midnight. None
differed. The shorter-side read depends on `daily_stats` matching the sessions; if it ever
drifts, `db:rebuild-rollups` restores it.

## 2026-12-17 · Public profiles (`GET /v1/users/:username`, [ADR 0025](adr/0025-profiles-and-friends.md))

A new public endpoint, cached per lowercased username for 30 s and at most 5,000 names. A miss
finds the account through the new index on `lower(username)`, reads the three cached boards, and
runs three queries: the user's sessions by local day for the all-time streak, their badges, and
(only for someone off the week board) their last 7 days. Measured on the throwaway stack (1 CPU
each) with the load-test seed, session lengths randomised to 60–240 s so totals differ, badges
backfilled, and one heavy user with a year at 6 h/day (32,850 sessions, `Europe/Berlin`): 2,001
users, 2.78 million sessions.

**The endpoint** over HTTP, 30 requests each, the boards already cached, p50 / p95:

| User                                   | Cache miss   | Cached       |
| -------------------------------------- | ------------ | ------------ |
| On the week board                      | 21 / 30 ms   | 2.0 / 2.5 ms |
| On no board (adds the last-7-days sum) | 22 / 26 ms   | 1.9 / 2.8 ms |
| Heavy, a year at 6 h/day               | 41 / 45 ms   | 1.5 / 4.5 ms |
| A name nobody has (404)                | 6.1 / 8.2 ms | 1.8 / 2.7 ms |

**In Postgres** (warm, p50): the lookup is an index scan on `users_username_lower_idx` (0.06 ms;
the sequential scan it replaces took 0.24 ms at 2,000 users and 6.2 ms at 100,000, 2026-12-05).
Sessions by local day take 0.6 ms for a seeded user and 12.5 ms for the heavy one, which grows
with history; on a miss, a user whose pages aren't in shared buffers takes 2–6 ms. The last 7 days
take 0.14 ms at any time of day; badges 0.07 ms.

**The leaderboard** now also selects `profile_public`. Each build was measured twice, alternating,
on the same data: p50 19–20 / 61 / 90–98 ms (day / week / month) on both.

**Under load.** `run.ts` plus about 2 profile requests per second to random seeded names and 1 per
second to names nobody has, p50 / p99 in ms (on `main` the profile route doesn't exist, so it's a
404 there):

| Endpoint                       | 1×, 5 min: `main` | 1×: this change | 5×, 3 min: `main` | 5×: this change |
| ------------------------------ | ----------------- | --------------- | ----------------- | --------------- |
| `GET /v1/leaderboard`          | 3.3 / 11.7        | 3.1 / 6.5       | 1.3 / 6.8         | 1.3 / 4.3       |
| `GET /v1/me/today`             | 2.9 / 7.0         | 3.0 / 7.7       | 1.8 / 6.0         | 1.8 / 5.3       |
| `GET /v1/presence/online`      | 5.4 / 10.9        | 5.1 / 9.9       | 2.5 / 14.0        | 2.4 / 7.0       |
| `POST /v1/presence`            | 7.3 / 16.0        | 7.0 / 11.5      | 3.3 / 16.2        | 3.2 / 13.7      |
| `POST /v1/sessions`            | 21.9 / 36.1       | 18.5 / 29.0     | 9.0 / 25.3        | 8.9 / 25.0      |
| `GET /v1/users/:username`      | 2.8 / 9.1 (404)   | 11.6 / 23.6     | 1.6 / 3.8 (404)   | 5.5 / 19.8      |
| `GET /v1/users/:username`, 404 | 2.9 / 5.6         | 4.3 / 9.7       | 1.6 / 6.5         | 2.1 / 6.6       |

Every other request was a 200 or 204. CPU average / peak at 1×: API 7.6 / 22% → 8.0 / 21%,
Postgres 7.2 / 22% → 7.9 / 14%; at 5×: API 15 / 27% → 14 / 20%, Postgres 14 / 23% → 15 / 24%. At
1× almost every profile request was a miss (2,001 names, 30 s cache); the 5× run followed it and
some were stale hits.

**Memory.** 100,000 distinct 39-character names nobody has, 20 at a time (about 6,400 requests a
second, all 404): the API's resident memory went 85 → 132 MB in the first 5,000 and only to 142 MB
by 100,000, then back to 100 MB 40 s later. `main` serving the same requests (route not found)
went 83 → 98 MB.

The profile adds no measurable cost to the other endpoints or to the leaderboard refresh, a miss
costs about 20 ms (40 ms for a year of heavy history), and the bound keeps made-up names from
growing memory. The heavy user's cost is the all-time days query, so it grows with history; the
cache absorbs repeat visits.

## 2026-12-18 · Friends board (`GET /v1/leaderboard/friends`, [ADR 0025](adr/0025-profiles-and-friends.md))

The public board's SQL became `rankedRows`, shared with the new friends board: the same query
limited to the viewer and their accepted friends (`user_id = any(...)` in the `daily_stats` scan and
the raw-session parts), with no top-100 cut, no cache and no `previousRank`. A friend's view of a
switched-off profile is built per request, outside the profile cache. Measured on the throwaway
stack (1 CPU each) with the load-test seed, which now includes login sessions, friendships (about 10
per user, about 206 for every hundredth, `load1` with all 1,999) and one profile in ten switched
off, and session lengths randomised to 60–240 s so totals differ: 2,000 users, 2.83 million
sessions, 15,584 friendships. Commit f6556be.

**Query cost, uncached** (p50, 20 runs, service call, by group size including the viewer; times are
UTC):

| Members | day, 00:00 / 09:00 / 12:00 / 16:30 | week                    | month                   |
| ------- | ---------------------------------- | ----------------------- | ----------------------- |
| 5       | 1.6 / 2.2 / 2.0 / 1.7              | 1.7 / 1.8 / 1.9 / 1.7   | 1.8 / 2.0 / 3.4 / 2.1   |
| 50      | 2.8 / 5.2 / 3.4 / 4.6              | 3.4 / 5.2 / 4.1 / 4.9   | 5.0 / 7.0 / 5.9 / 7.4   |
| 500     | 12.8 / 17.1 / 64 / 18.2            | 18.5 / 21.0 / 82 / 22.8 | 30.8 / 27.0 / 70 / 37.7 |
| 2,000   | 40 / 49 / 90 / 43                  | 65 / 66 / 148 / 68      | 102 / 88 / 177 / 97     |

(The 500-member noon cells were noisy; best of 20 were 28 / 35 / 62 ms. These group sizes were
measured on the seed before friendships were added to it, with the same query.) Over HTTP on the
final seed, p50 / p95: a user with about 10 friends 3.0–3.5 / 3.2–7.3 ms; a hundredth user (207
members) 9–14 / 10–17 ms; `load1` (2,000 members) 32 / 35 (day), 57 / 60 (week), 72 / 86 (month).
A friend's view of a switched-off profile: 3.2 / 14 ms; a stranger's 404: 2.3 / 2.7 ms.

**Plans.** Small groups use the `(user_id, day, language)` and `(user_id, started_at)` indexes and
never scan `daily_stats`. At 500 the rollup is still read by index, but the raw half-day slices go
through the `started_at` index and are filtered by user, discarding 16–27k rows per slice, which is
where the noon cost comes from. At 2,000 it is the public board's plan.

**The public board is unchanged:** p50 at 12:00 UTC 48.6 → 52.4 / 78.1 → 79.3 / 108.0 → 108.5 ms
(day / week / month), and the same at 00:00, 09:00 and 16:30; output identical for 1,500 entries.

**Under load** (`run.ts` with friends traffic, 2 friends-board and 2 profile requests a second;
`main` has no friends board, so it ran with `FRIENDS_RPS=0`), p50 / p99 in ms:

| Endpoint                      | 1×, 10 min: `main` | 1×: this change | 5×, 3 min: `main` | 5×: this change |
| ----------------------------- | ------------------ | --------------- | ----------------- | --------------- |
| `GET /v1/leaderboard`         | 3.5 / 7.9          | 3.6 / 8.4       | 1.6 / 6.4         | 1.7 / 8.5       |
| `GET /v1/leaderboard/friends` | n/a                | 13.2 / 30.4     | n/a               | 7.3 / 21.9      |
| `GET /v1/me/today`            | 3.0 / 6.3          | 3.5 / 7.7       | 2.0 / 6.4         | 1.9 / 5.8       |
| `GET /v1/presence/online`     | 6.1 / 14.1         | 6.6 / 14.3      | 2.7 / 8.4         | 2.7 / 13.1      |
| `GET /v1/users/:username`     | 7.7 / 16.9         | 8.8 / 19.3      | 3.9 / 12.8        | 3.5 / 21.2      |
| `POST /v1/presence`           | 7.3 / 13.7         | 7.6 / 12.9      | 3.6 / 16.3        | 3.5 / 15.4      |
| `POST /v1/sessions`           | 19.3 / 29.2        | 15.5 / 27.2     | 8.5 / 24.4        | 7.9 / 23.7      |

Every response was a 200, 204 or an expected 404 (on `main` a friend's request for a switched-off
profile is a 404). CPU average / peak at 1×: API 7.8 / 19% → 8.7 / 20%, Postgres 7.4 / 26% → 8.5 /
28%; at 5×: API 15.9 / 24% → 15.9 / 22%, Postgres 13.0 / 30% → 14.1 / 32%.

**Exactness.** The friends board matched a brute-force ranking of raw sessions at seven moments
(00:00, 09:00, 11:59:59.999, 12:00, 12:00:00.001, 16:30, 23:59:59.999) × 3 ranges × 4 group sizes:
51,255 rows, 0 differed (on the earlier seed, same SQL).

**Conclusion.** Friends traffic adds about a point of Postgres CPU and slows nothing else. A board of
about 200 friends takes 10–17 ms and one of 2,000 takes 32–72 ms (up to 177 ms at noon), so no cap
or cache is needed yet. If groups of 1,000 or more become common, add a short per-user cache or a
cap near 500 first. Not tested: many concurrent requests to one 2,000-member board.

## 2026-12-18 · Live friend notifications (`GET /v1/me/events`, [ADR 0025](adr/0025-profiles-and-friends.md))

`GET /v1/me/events` holds a Server-Sent Events stream per open tab. Each API server has one Postgres
`LISTEN` connection, outside the pool, and `pg_notify` runs in the transaction that sends or accepts
a request. Measured on the throwaway stack (1 CPU each) with the load-test seed (2,000 users, 3.0
million sessions, 15,584 friendships, `load1` with 1,999 friends), every run from a fresh copy of the
same database. `main` has no events route, so it ran the same `run.ts` with `EVENT_STREAMS=0` and
the same friend requests.

**Catch-up queries** (`GET /v1/friends/notifications`, HTTP, 30 warm requests, p50 / p95):

| User                                             | Time         | Size    |
| ------------------------------------------------ | ------------ | ------- |
| Typical (about 10 friends, 5 unseen acceptances) | 2.2 / 2.7 ms | 0.2 KB  |
| `load1`, 1,999 unseen acceptances                | 6.3 / 7.2 ms | 81 KB   |
| `load1`, nothing unseen                          | 3.4 / 5.5 ms | 0.03 KB |

In Postgres both queries read through a BitmapOr of `friendships_user_a_user_b_pk` and
`friendships_user_b_idx`: 0.05 ms (waiting count) and 0.12 ms (unseen list) for a typical user, 0.39
and 3.6 ms for `load1`, where the time is the 1,999 `users` lookups and the sort. `requested_by`
alone has no index and was a sequential scan (0.6 ms at 15,584 rows). After this run the list was
capped at 500 (`FRIEND_NOTIFICATIONS_PAGE`), the most one "seen" call takes, so `load1`'s answer is
now at most about 20 KB and a client clears it a page at a time.

**Memory per stream** (API restarted, streams open 30 s): RSS 81 MB with none, 130 MB with 500, 171
MB with 2,000, about 45 KB per stream (27 KB marginal from 500 to 2,000). One file descriptor each,
no database connection.

**Delivery** (from the friend request's response to the event on the recipient's stream, with 500 to
2,000 streams open): p50 0.1 to 0.2 ms, p99 0.5 to 0.9 ms, max 2 ms, at idle, at 800 clients and at
5×. No event was lost; one in a few hundred arrives before the client has read the response.
`pg_notification_queue_usage()` was 0 after every run.

**Under load.** p50 / p99 in ms, 800 clients 5 min, 5× 3 min, 0 / 500 / 2,000 streams open. The
2,000 streams were opened 20 ms apart: from the host, Docker Desktop's port forwarding refused about
150 to 200 of 2,000 opened in one burst, while 2,000 opened at once from inside the API's container
all connected, so it isn't a limit of the API. `run.ts` now opens its streams 20 ms apart too.

| Endpoint                      | 1×: `main`  | 1×: 500     | 1×: 2,000   | 5×: `main` | 5×: 500    | 5×: 2,000  |
| ----------------------------- | ----------- | ----------- | ----------- | ---------- | ---------- | ---------- |
| `GET /v1/leaderboard`         | 3.7 / 10.8  | 3.5 / 8.6   | 4.5 / 11.7  | 1.5 / 16.9 | 1.7 / 10.4 | 2.4 / 13.3 |
| `GET /v1/leaderboard/friends` | 12.1 / 28.8 | 11.8 / 28.8 | 12.4 / 28.2 | 5.9 / 40.0 | 6.4 / 34.7 | 6.7 / 32.3 |
| `GET /v1/users/:username`     | 7.9 / 18.3  | 8.2 / 19.2  | 9.3 / 26.7  | 3.9 / 32.1 | 4.2 / 13.1 | 5.2 / 25.6 |
| `GET /v1/me/today`            | 3.1 / 8.3   | 3.0 / 8.7   | 3.6 / 7.9   | 2.0 / 9.9  | 1.8 / 5.8  | 2.2 / 9.3  |
| `GET /v1/presence/online`     | 5.7 / 14.0  | 4.6 / 14.5  | 5.5 / 19.2  | 2.8 / 27.7 | 2.7 / 25.2 | 2.7 / 107  |
| `POST /v1/presence`           | 7.4 / 14.2  | 6.3 / 14.8  | 6.7 / 14.2  | 3.6 / 24.9 | 3.3 / 14.0 | 3.6 / 31.7 |
| `POST /v1/sessions`           | 18.4 / 36.4 | 16.8 / 36.2 | 17.4 / 33.9 | 8.3 / 37.5 | 7.7 / 23.6 | 8.0 / 70.8 |
| `POST /v1/friends/requests`   | 11.2 / 21.3 | 10.1 / 61.2 | 10.2 / 26.6 | 5.9 / 19.9 | 4.9 / 343  | 5.9 / 495  |

Every request was a 200, 201 or 204 apart from the same expected 404s and 409s on every build. API
CPU average / peak at 1×: 8.5 / 27% (`main`), 10.1 / 39% (500), 12.0 / 29% (2,000); at 5×: 15.5 /
26%, 17.8 / 40%, 16.0 / 27%. Postgres CPU unchanged (1×: 7.9 / 29%, 8.1 / 23%, 8.4 / 30%). API memory
at 1× averaged 132, 140 and 211 MiB. The medians match `main`. The 5× tails with streams open include
one stall of about 0.3 to 0.5 s that hit every endpoint at once (single runs, cause not isolated;
the burst-opened 2,000-stream run at 5× had `POST /v1/sessions` p99 36 ms).

Streams cost memory and a little API CPU, not database time, and the request paths are unchanged.
A reconnect herd (every stream dropped at once, as in a deploy) took 0.5 to 1.5 s to come back,
queued behind the pool for each stream's one session lookup. Not yet tested: more than one API
server, a Postgres restart while streams are open, and streams through a real proxy.

## 2026-12-18 · `streak=false` skips the all-time streak (#90)

`GET /v1/me/stats` takes an optional `streak=false` that leaves out the streak, the only figure that
reads the user's whole history (a `select distinct` of their local active days). The profile sends
it on tab switches and its 365-day fetch, and the share dialog and `/share/card` on their 365-day
fetch; the first answer still brings the streak. Without the parameter the answer is unchanged.

### One heavy user: a year at 6 h/day (32,850 sessions), 60 warm requests, JIT off

| Request (`tz=UTC`), p50 (p95) | main         | branch       | branch, `streak=false` |
| ----------------------------- | ------------ | ------------ | ---------------------- |
| `/v1/me/stats?range=7d`       | 16.7 ms (90) | 16.8 ms (69) | 4.9 ms (61)            |
| `range=30d`                   | 17.1 ms (76) | 16.1 ms (68) | 6.2 ms (46)            |
| `range=365d`                  | 91 ms (162)  | 96 ms (119)  | 101 ms (107)           |

The streak is one index-only scan of all 32,850 sessions (15 ms on its own), so it costs 10 to 12 ms
of a 7- or 30-day request and nothing visible next to the 365-day heatmap and daily series. A
profile visit (7 days, then 30 and 365) now reads the whole history once instead of three times;
its total barely moves (128 ms to 124 ms), so this is less database work rather than a visible
speed-up. Without the flag the branch is as fast as main.

With Postgres's default `jit=on`, the same requests alternate between about 20 and 80 ms whatever
the parameter (the 30-day p50 read 17 to 63 ms across runs), so the table was taken with `jit=off`.

## 2026-12-18 · The profile's first week drawn on the server (#88)

`/dashboard` used to show skeletons until the browser had fetched the 7-day stats, because days are
bucketed in the viewer's time zone and the server didn't know it. `/v1/me` now returns the zone
already saved for badges, and the page fetches the week in it alongside its other server requests.
If the browser's zone differs (travelling), or none is saved yet, the browser fetches as before.

### Time from navigation until the stats are on screen

A production build (`next build` and `next start`) against the API on the same machine, the seeded
demo user, headless Chrome in Europe/Berlin, the page cached after one warm-up, 20 runs per path,
two rounds. "On screen" is when the profile's "Coded on …" note appears.

| Path                                   | p50, round 1 / 2 | p90, round 1 / 2 |
| -------------------------------------- | ---------------- | ---------------- |
| Zone saved: stats in the server's HTML | 32 / 32 ms       | 51 / 42 ms       |
| No zone saved: fetched in the browser  | 38 / 42 ms       | 49 / 49 ms       |

About 6 to 10 ms faster here, where the browser, web app and API share one machine. A second run
with a different harness (the reviewer's) put the same two paths at about 47–50 ms and 118–128 ms:
the gap depends on how the browser's request is timed, but it's in the same direction. The saving
is one round trip from the browser to the API after the page has loaded and hydrated, so on a real
network it grows with the latency between the visitor and the server, and the skeletons are gone.
The cost is that the HTML now waits for the week: it runs in parallel with the page's other three
requests, and measured about 2–3 ms more before the first byte for the demo user, more for a heavy
user (their 7-day stats took about 17 ms above).

## Summary

| Run                    | Requests | Errors | Worst p99 (endpoint)       | Postgres CPU avg / peak |
| ---------------------- | -------- | ------ | -------------------------- | ----------------------- |
| Baseline · 800 clients | 13,796   | 0      | 622 ms (leaderboard)       | 7% / 48%                |
| Baseline · 5×          | 1,213    | 0      | minutes (all, collapse)    | 99.7% / 107%            |
| Layer 1 · 800 clients  | 13,842   | 0      | 37 ms (sessions)           | 9% / 53%                |
| Layer 1 · 5×           | 34,444   | 0      | 52 ms (sessions)           | 15% / 44%               |
| Layer 2 · 800 clients  | 13,805   | 0      | 29 ms (sessions)           | 5% / 12%                |
| Layer 2 · 5×           | 34,428   | 0      | 20 ms (sessions, presence) | 14% / 20%               |
| `/me/today` · 800      | 13,761   | 0      | 30 ms (sessions)           | not recorded            |
| Badges · 800           | 13,804   | 0      | 37 ms (sessions)           | not recorded            |
| Profiles · 800         | 7,755    | 0      | 29 ms (sessions)           | 7.9% / 14%              |
| Profiles · 5×          | 19,100   | 0      | 25 ms (sessions)           | 15% / 24%               |
| Friends · 800          | 16,237   | 0      | 30 ms (friends board)      | 8.5% / 28%              |
| Friends · 5×           | 19,270   | 0      | 24 ms (sessions)           | 14.1% / 32%             |
| Events · main · 800    | 8,268    | 0      | 36 ms (sessions)           | 7.9% / 29%              |
| Events · main · 5×     | 19,384   | 0      | 40 ms (friends board)      | 14.5% / 48%             |
| Events · 500 · 800     | 8,741    | 0      | 61 ms (friend requests)    | 8.1% / 23%              |
| Events · 500 · 5×      | 19,879   | 0      | 343 ms (one stall)         | 13.6% / 31%             |
| Events · 2,000 · 800   | 10,250   | 0      | 34 ms (sessions)           | 8.4% / 30%              |
| Events · 2,000 · 5×    | 21,353   | 0      | 495 ms (one stall)         | 13.0% / 23%             |

**Conclusions:**

- A small VPS (2 vCPU, ~3 GB for the API and Postgres) handles about 4,000 people coding at once with
  every endpoint under 20 ms at p99 and both processes under a fifth of a CPU on average. 800 people
  (our planning number) use well under 10%.
- The leaderboard was the only bottleneck. Layer 1 stops requests from waiting for it and stops
  concurrent refreshes from piling up; Layer 2 makes the refresh itself cheap and keeps it from
  growing with session history.
- Not yet tested: more than 2,000 distinct users (the seed's limit), months of history, and a real
  network between the web app, the API and the database. Live measurements are tracked in
  [#17](https://github.com/SalehKhatri/forkyou/issues/17).
