# Performance

How fast the API is now, as last measured. When a change is re-measured, its rows below are
updated in place; the full before/after tables and the reasoning live in the PR that measured it.

## Current numbers

Times in ms. "Under load" is `run.ts` at 800 clients (1×) and `SPEED=5` (5×), with 500 live-event
streams open, reported as p50 / p99. Other rows are single requests on a warm server. The heavy user
has a year at 6 h/day (about 32,850 sessions).

| What                                            | Metric                                                    | Value                                                                  | Measured in |
| ----------------------------------------------- | --------------------------------------------------------- | ---------------------------------------------------------------------- | ----------- |
| `GET /v1/leaderboard` (from the 30 s cache)     | under load, 1× · 5×                                       | 3.5 / 8.6 · 1.7 / 10.4                                                 | #149        |
| Leaderboard refresh, day / week / month         | p50 at 12:00 UTC (the slowest hour)                       | 52 / 79 / 109                                                          | #145        |
| Leaderboard refresh, day / week / month         | p50 at 00:30 and 18:00 UTC                                | 18–19 / 31–33 / 56–57                                                  | #132        |
| `GET /v1/leaderboard/friends` (not cached)      | under load, 1× · 5×                                       | 11.8 / 28.8 · 6.4 / 34.7                                               | #149        |
| Friends board by group size                     | p50, ~10 / ~207 / 2,000 members                           | 3.0–3.5 / 9–14 / 32–72 (query up to 177 at 12:00 UTC)                  | #145        |
| `GET /v1/users/:username`                       | under load, 1× · 5×                                       | 9.7 / 20.8 · 5.1 / 19.9 (same session's main: 9.7 / 32.4 · 4.3 / 17.2) | #205        |
| Public profile, one request                     | p50 / p95: miss · heavy-user miss · cached · unknown name | 21 / 30 · 41 / 45 · 2.0 / 2.5 · 6.1 / 8.2                              | #137        |
| Public profile, signed in, cached               | p50, before · after the block lookup (ADR 0027)           | 0.3 · 0.8 (localhost; only the difference compares with #137)          | #205        |
| `GET /v1/me/today`                              | under load, 1× · 5×                                       | 3.0 / 8.7 · 1.8 / 5.8                                                  | #149        |
| `GET /v1/me/stats`, heavy user, `jit=off`       | p50, 7d / 30d / 365d                                      | 16.8 / 16.1 / 96; with `streak=false` 4.9 / 6.2 / 101                  | #169        |
| `GET /v1/me/badges`, heavy user                 | p50                                                       | about 110                                                              | #109        |
| `POST /v1/sessions` (badge awards included)     | under load, 1× · 5×                                       | 16.8 / 36.2 · 7.7 / 23.6                                               | #149        |
| Badge awards after one upload, heavy user       | p50, a day already active · first upload of a day         | 4.6 · 17–18                                                            | #107        |
| `POST /v1/presence`                             | under load, 1× · 5×                                       | 6.3 / 14.8 · 3.3 / 14.0                                                | #149        |
| `GET /v1/presence/online`                       | under load, 1× · 5×                                       | 4.6 / 14.5 · 2.7 / 25.2                                                | #149        |
| `POST /v1/friends/requests`                     | under load, 1× · 5×                                       | 10.1 / 61.2 · 4.9 / 343 (one stall hit every endpoint)                 | #149        |
| `GET /v1/friends/notifications`                 | p50, typical · 1,999 unseen                               | 2.2 · 6.3 (measured before the list was capped at 500)                 | #149        |
| `GET /v1/me/events` streams                     | memory per stream · delivery p99                          | about 45 KB · under 1 ms                                               | #149        |
| Rank badges (background, hourly)                | full ranking, 10,000 users × 1 year                       | 2.8–3.7 s                                                              | #108        |
| Staff overview (cached 60 s)                    | each figure's query · cached p50                          | up to 250 · 5.2                                                        | #35         |
| Staff review queue (cached 60 s)                | "no breaks" query · cached p50                            | 470–610 · 2.2                                                          | #36         |
| Staff user search, 100,000 users                | query                                                     | 6–12 (sequential scan; one account by name now uses an index)          | #100, #137  |
| Share card render (`/share/card`, web at 1 CPU) | p50 by card · first after start                           | 160–922 · about 2,800                                                  | #121        |
| `/dashboard` week on screen (server-rendered)   | p50, local machine                                        | 32                                                                     | #183        |
| Capacity at 5× (about 4,000 people coding)      | p50 · Postgres CPU average                                | every endpoint under 10 · about 14%                                    | #149        |

## How we measure

- **Stack:** a throwaway Docker stack sized like a small VPS: API 1 CPU / 1 GB, Postgres 1 CPU /
  2 GB with default settings (web 1 CPU / 1 GB when a page is measured). Never the dev database.
- **Data:** `apps/api/scripts/load/seed.sql`: 2,000 users with 30 days of sessions, friendships,
  login sessions and one profile in ten switched off: about 2.7 million sessions, varying by a
  few hundred thousand between seeds ([#233](https://github.com/SalehKhatri/forkyou/issues/233)),
  every one 240 s long, so all totals tie. Where ranks matter, the numbers below were measured after
  randomising session lengths to 60–240 s on the throwaway database (2.8–3.0 million sessions).
  Per-user costs add the heavy user (`heavy-user.sql`).
- **Traffic:** `run.ts`, where 800 clients behave like 800 people coding at once (about 23
  requests a second); `SPEED=5` approximates 4,000. Latencies come from the load generator, so they
  include the hop into the container.
- **How to run it:** `pnpm perf:bench` (`scripts/perf/perf-bench.mjs`) compares `main` and a branch:
  four runs (main, branch, branch, main), each on a fresh copy of the same seeded database with
  Postgres restarted, averaged per build. A difference counts only past twice that metric's noise
  (the gap between main's two runs), ±15 % and ±2 ms; **Slower, needs work** is +50 % and +5 ms. It
  prints the rows to change here. The quick default loads each run for 2 minutes;
  `--full` loads each for 6 minutes at 1× and 4 at 5×, and only it gives the under-load rows. By hand: [`apps/api/scripts/load/README.md`](../apps/api/scripts/load/README.md).
- **Query budgets, in CI:** [`apps/api/test/query-budgets.test.ts`](../apps/api/test/query-budgets.test.ts)
  counts the SQL statements one request sends to the leaderboard, `/v1/me/today`, a public profile
  and the friends board, with 3 people and with 30, and expects the same exact number. It catches
  an N+1 or an extra round trip in `pnpm test`, where timings would be noise. A change that adds a
  query on purpose updates the budget in that file and says why in the PR.
- **Query timings:** warm, p50 of 50 runs (`apps/api/scripts/load/queries.ts`), with the API
  stopped so its background refreshes don't share Postgres's CPU. Compare with `jit=off`: with Postgres's default
  `jit=on` the same 30-day stats request read 17 to 63 ms across runs.
- **Time of day matters:** a board's partial first and last days each read up to half a day of raw
  sessions, and the seed's activity is 09:00–16:30 UTC, so 12:00 UTC is the worst case. Quote it.
- **Docker Desktop:** from the host, its port forwarding refuses a few hundred of 2,000 connections
  opened in one burst. Open streams about 20 ms apart, as `run.ts` does.

What the numbers say today:

- Our planning number, 800 people coding at once, uses about a tenth of each container's CPU. At 5×
  every endpoint's p50 stays under 10 ms; tails rise when background work shares Postgres's one CPU.
- Expensive work never sits in front of a request: the leaderboard, profiles, staff pages and rank
  badges are cached and refreshed in the background (ADR 0023). The friends board is the one
  uncached ranking; groups of 1,000 or more would need a cap or a short cache first.
- Not tested yet: more than one API server, months of history, a real network between the web
  app, the API and the database, and a Postgres restart with streams open. Live measurements are
  tracked in [#17](https://github.com/SalehKhatri/forkyou/issues/17).
