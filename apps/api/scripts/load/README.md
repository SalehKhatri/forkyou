# Load test

Checks how the API copes with realistic traffic and data volume. The current numbers and
conclusions are in [docs/performance.md](../../../../docs/performance.md); rerun this before a
release that touches ingestion, presence, stats, the leaderboard, profiles or friends.
`pnpm perf:bench` runs the whole comparison of `main` and a branch (below).

- `seed.sql` creates 2,000 users with API keys (`fy_load_1` … `fy_load_2000`), browser login
  sessions (cookie `fy_load_session_1` …) and 30 days of sessions, about 2.7 million
  rows, varying by a few hundred thousand between seeds ([#233](https://github.com/SalehKhatri/forkyou/issues/233)). It also
  makes friends ([ADR 0027](../../../../docs/adr/0027-profiles-and-friends.md)): user N with N+1 … N+5, so most
  people have about 10; every hundredth user with the next 200 as well; and `load1`
  with everyone (1,999), the worst case. One profile in ten is switched off.
- `run.ts` simulates editor extensions on the VS Code extension's schedule (presence every
  60 s, an upload every 3–5 minutes followed by a `/v1/me/today` request) plus leaderboard and
  online-list traffic, and, signed in as random users, friends boards and profiles. Half the
  profile requests are a friend's, so a switched-off one takes the uncached friend's view. It holds
  live-event streams open all run (`EVENT_STREAMS`, like visible tabs) and sends friend requests
  between random users so they get real events. It prints latency per endpoint, the streams' time
  to `ready`, and how many friend events they received.
- `heavy-user.sql` adds one user, `heavy`, with a year at 6 hours a day (32,850 sessions).
- `queries.ts` times the busy service functions (boards, profiles, stats, badges) at fixed
  moments, midnight UTC and the seed's busy hours included, for the heavy user too.

`pnpm perf:bench` (`scripts/perf/perf-bench.mjs`) runs all of it for `main` and the working tree on
the stack below and prints a verdict; the steps here are for a run by hand.

**Never run either against a database with real data.** Use the throwaway stack below.

## Run it

From the repo root, start a separate stack with its own database volume and resource limits
roughly like a small VPS (1 CPU and 1 GB for the API, 1 CPU and 2 GB for Postgres):

```bash
cat > /tmp/forkyou-load.yml <<'EOF'
services:
  postgres: { cpus: "1", mem_limit: 2g, volumes: ["loadpg:/var/lib/postgresql/data"] }
  api: { cpus: "1", mem_limit: 1g }
volumes:
  loadpg: { name: forkyou_loadtest_pgdata }
EOF
POSTGRES_PORT=5434 API_PORT=4100 docker compose -p forkyou-load \
  -f docker-compose.yml -f /tmp/forkyou-load.yml up -d --build --wait postgres api
docker exec -i forkyou-load-postgres-1 psql -U forkyou -d forkyou_v2 < apps/api/scripts/load/seed.sql
docker exec -i forkyou-load-postgres-1 psql -U forkyou -d forkyou_v2 < apps/api/scripts/load/heavy-user.sql
```

Then run the simulation (800 clients for 10 minutes):

```bash
BASE_URL=http://localhost:4100 CLIENTS=800 DURATION_S=600 \
  pnpm --filter @forkyou/api exec tsx scripts/load/run.ts
```

| Variable          | Default                 | Meaning                                                |
| ----------------- | ----------------------- | ------------------------------------------------------ |
| `CLIENTS`         | `800`                   | Simulated editors (up to 2,000, one per seeded key)    |
| `SPEED`           | `1`                     | Multiplies each client's request rate (`5` ≈ 5× users) |
| `DURATION_S`      | `600`                   | Length of the run                                      |
| `LEADERBOARD_RPS` | `2`                     | Leaderboard requests per second (random range)         |
| `ONLINE_RPS`      | `1`                     | Online-list requests per second                        |
| `FRIENDS_RPS`     | `2`                     | Friends-board requests per second (random user, range) |
| `PROFILE_RPS`     | `2`                     | Profile requests per second (half a friend's)          |
| `EVENT_STREAMS`   | `500`                   | Live-event streams held open all run, one per user     |
| `REQUEST_RPS`     | `0.5`                   | Friend requests per second, to send the streams events |
| `WARMUP_S`        | `0`                     | Runs this long first without recording latencies       |
| `REPORT_JSON`     | unset                   | Also writes the summary to this file as JSON           |
| `BASE_URL`        | `http://localhost:4100` | API to test                                            |

Watch resource use alongside with `docker stats forkyou-load-api-1 forkyou-load-postgres-1`.

Clean up afterwards:

```bash
docker compose -p forkyou-load down
docker volume rm forkyou_loadtest_pgdata
```
