# Deployment

## Topology

| Piece            | Where                                      | How it deploys                                                                              |
| ---------------- | ------------------------------------------ | ------------------------------------------------------------------------------------------- |
| Web (`apps/web`) | Vercel                                     | Vercel Git integration: previews per PR, production from `main`                             |
| API (`apps/api`) | Any Docker host (Railway, Render, Fly.io…) | `deploy-api.yml` publishes `ghcr.io/<owner>/forkyou-api`, then calls the host's deploy hook |
| Database         | Managed Postgres 17 (Neon, Supabase, RDS…) | Migrations run when the API container starts                                                |

The API is a long-running container, not serverless ([ADR 0021](adr/0021-architecture.md)).

## Pipelines

```
PR opened ──▶ CI: lint · build · typecheck · test (Postgres) · scripts' tests · .vsix package + check · Docker build
              Vercel: preview deployment of the web app

merge to main ──▶ CI ──(success)──▶ Deploy API: build + push image ──▶ deploy hook
                └──▶ Vercel: production deploy of the web app
```

- The **ruleset "Protect main"** (a GitHub setting, not in the repository) sends every change
  through a pull request (no approvals needed), allows only squash merges with linear history,
  requires the **Lint, typecheck, test, build** and **Docker images build** checks and resolved
  threads, and lets nobody force-push or bypass it. `pr.yml`'s **Title, branch, privacy, size**
  check runs on every PR too (title edits included).
- `deploy-api.yml` runs after CI succeeds on `main` (or via _Run workflow_) in the **`production`
  environment**, which accepts only `main` and waits for a maintainer to approve each run. **To
  release**, merge to `main`, then check `https://forkyou.dev/api/health` → `{"status":"ok"}`.

## One-time setup

1. **Database:** create a Postgres 17 database and note its connection string (with
   `?sslmode=require` if the provider needs it).
2. **GitHub OAuth app:** homepage `https://forkyou.dev`, callback
   `https://forkyou.dev/api/auth/github/callback`; one app per environment (local, preview,
   production).
3. **API host:** point the service at `ghcr.io/<owner>/forkyou-api:latest` (make the package public,
   or give the host a GHCR pull token), health check `/health`, port `4000`, with these variables.
   Then copy the host's **deploy hook URL** into the secret `API_DEPLOY_HOOK_URL` (repo → Settings →
   Environments → `production`); without it, the workflow publishes the image and skips the trigger.

   | Variable                                    | Value                                          |
   | ------------------------------------------- | ---------------------------------------------- |
   | `NODE_ENV`                                  | `production`                                   |
   | `PORT`                                      | `4000` (or the host's injected port)           |
   | `DATABASE_URL`                              | production connection string                   |
   | `WEB_URL`                                   | `https://forkyou.dev`                          |
   | `GITHUB_CLIENT_ID` / `GITHUB_CLIENT_SECRET` | production OAuth app                           |
   | `GITHUB_REDIRECT_URI`                       | `https://forkyou.dev/api/auth/github/callback` |
   | `SUPER_ADMIN_GITHUB_IDS`                    | the maintainer's GitHub id (see Staff)         |

4. **Vercel:** import the repo with **Root Directory** `apps/web` (Vercel detects pnpm and
   Turborepo), set `API_URL` to the API's public URL (e.g. `https://api.forkyou.dev`) and add
   `forkyou.dev`. Browsers and extensions call `https://forkyou.dev/api/...`, rewritten to `API_URL`.

**Self-hosting the web app** instead of Vercel uses its container image:

```bash
docker build -f apps/web/Dockerfile --build-arg API_URL=https://api.example.com -t forkyou-web .
docker run -p 3000:3000 -e API_URL=https://api.example.com forkyou-web
```

`API_URL` is needed at build time (Next.js bakes in the `/api` rewrite) and runtime (server-side
fetches). Serve over HTTPS (the cookie is `__Host-` + `Secure`). See `docker-compose.yml` for all.

## Changing the API image

The image stays slim, runs as `USER node` and builds from the repository root. After changing the
build, check that the production bundle still has `dist/`, `drizzle/` and production
`node_modules`:

```bash
pnpm deploy --filter @forkyou/api --prod --legacy "$(mktemp -d)/api"
```

## Rolling back

- **API**: redeploy the previous image, tagged with its full commit SHA
  (`ghcr.io/<owner>/forkyou-api:sha-<40-character SHA>`). Migrations are forward-only, so the older
  API must work on the newer schema
  ([AGENTS.md → Contract and data](../AGENTS.md#contract-and-data)).
- **Web**: _Promote_ the previous deployment in Vercel.
- **Rolling back past the `daily_stats` rollup** (ADR 0023) and forward again leaves the older
  version's sessions out of it. Rebuild it once, safely while the API runs, from a checkout (the
  image has no scripts) with production's `DATABASE_URL`:
  `pnpm --filter @forkyou/api db:rebuild-rollups`.

## Launching badges

Uploads award badges (ADR 0026); older history needs a one-off backfill after the release that
ships them, from a checkout with production's `DATABASE_URL` (safe while the API runs, and to
rerun): `pnpm --filter @forkyou/api db:award-badges`. Rank badges need none: the API ranks every
finished week within seconds of starting, then hourly.

## Logs

In production (`NODE_ENV=production`) the API writes one JSON object per line to stdout; locally,
short readable lines. Logs never contain API keys, cookies, request bodies, query strings, IP
addresses, usernames or user ids. `/health` isn't logged.

| `msg`                                                            | Fields; meaning                                                                             |
| ---------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| `request`                                                        | `method`, `route` (pattern, e.g. `/v1/keys/:id`), `status`, `ms`, `requestId`               |
| `ingest`                                                         | `accepted`, `duplicates`, `rejected` (count per reason), `badges`, `requestId`              |
| `unhandled error`                                                | `error` (stack), `requestId`; the client got a `500` with that request id                   |
| `badge award failed`                                             | `error`, `requestId`; the upload was stored, its badges come with the next one              |
| `rank badges awarded`                                            | `before` (the Monday weeks are ranked up to), `earned`; hourly, only if any                 |
| `rank badges failed`                                             | `error`; previous standings are served, retried within the hour                             |
| `leaderboard refresh failed`, `profile refresh failed`           | `range` (boards only), `error`; the stale board or profile is still served                  |
| `staff overview refresh failed`, `review queue refresh failed`   | `error`; staff see the previous one until it succeeds                                       |
| `leaderboard warm-up failed`                                     | `range`, `error`; at start-up; the first request for that board loads it                    |
| `deleted expired login sessions`, `expired session sweep failed` | `count` / `error`; the hourly sweep of expired browser logins (a failure retries next hour) |
| `github oauth exchange failed`                                   | `error`, `requestId`; the user is sent to `/login?error=github`                             |
| `bad friend event`                                               | `error`; an unreadable live-event payload, dropped                                          |
| `couldn't listen for friend events; retrying`                    | `error`, `inMs`; Postgres unreachable at start-up, retried with backoff                     |
| `api listening`                                                  | `port`; once, at start-up                                                                   |
| `GITHUB_CLIENT_ID/SECRET not set: login is disabled`             | at start-up; sign-in answers `503 oauth_unconfigured`                                       |

Alert targets: [#17](https://github.com/SalehKhatri/forkyou/issues/17); load-test numbers to
compare: [performance.md](performance.md). With the log in `api.log` (most hosts export or stream
it), [`jq`](https://jqlang.org) answers the usual questions:

```bash
jq -r 'select(.msg=="request") | .route' api.log | sort | uniq -c | sort -rn   # requests per route
jq -s 'map(select(.msg=="request")) | group_by(.route) | map({route: .[0].route, n: length,
  p95: (map(.ms) | sort | .[(length * 0.95 | floor)])})' api.log               # p95 ms per route
jq -s 'map(select(.msg=="request")) | (map(select(.status >= 500)) | length) / length' api.log  # 5xx share
jq -s 'map(select(.msg=="ingest") | .rejected | to_entries[]) | group_by(.key)
  | map({reason: .[0].key, sessions: (map(.value) | add)})' api.log            # rejections by reason
```

## Staff

Super admins are GitHub **ids**, not usernames, in `SUPER_ADMIN_GITHUB_IDS` (comma-separated;
restart after changing): `curl -s https://api.github.com/users/<username> | grep '"id"'` finds one.
They appoint admins and moderators on `/admin` (after their first sign-in); `admin_actions` logs it.

Staff hide and show accounts on `/admin`, which records who did it. When the web app is down, the
`leaderboard` CLI does the same from a checkout with `DATABASE_URL` set to production, unaudited,
showing within a minute ([ADR 0024](adr/0024-moderation-and-staff.md)):

```bash
pnpm --filter @forkyou/api leaderboard hide <username> --reason "24 h a day for a week" --show-reason
pnpm --filter @forkyou/api leaderboard list
pnpm --filter @forkyou/api leaderboard show <username>    # undo
```

The user keeps their stats and sees a dashboard notice with the appeal address (and, with
`--show-reason`, the reason; their export has it anyway, so write it for them). Check the `ingest`
logs (rejection reasons) and the user's sessions before hiding anyone.
