# Architecture

## Components

```mermaid
flowchart LR
  subgraph Editors
    VS[VS Code] & JB[JetBrains] & NV[Neovim]
  end
  subgraph Web["apps/web (Next.js)"]
    Pages[Pages & components]
    Proxy["/api/* rewrite"]
  end
  API["apps/api (Hono)"]
  DB[(PostgreSQL)]

  Editors -- "Bearer API key<br/>POST /v1/sessions, /v1/presence" --> Proxy
  Browser((Browser)) --> Pages
  Browser -- "cookie" --> Proxy
  Pages -- "server-side fetch,<br/>cookie forwarded" --> API
  Proxy --> API
  API --> DB
```

| Component                      | Responsibility                                                                                                                                                                |
| ------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Editor extensions**          | Detect coding sessions (start on activity, end on idle, blur or file change), queue them on disk, send batches, send presence heartbeats. See [extensions.md](extensions.md). |
| **API** (`apps/api`)           | Authenticate, validate, store sessions idempotently, enforce plausibility, compute stats, the leaderboard and presence. The only component that touches the database.         |
| **Web** (`apps/web`)           | Render pages. Server components read through the API; client components call `/api/*`. Holds no business logic and no database access.                                        |
| **Shared** (`packages/shared`) | The wire contract: Zod schemas, TypeScript types and limits. The API validates with them; the web and extensions build against them.                                          |

Inside the API, routes are grouped by area: `src/routes/v1.ts` only mounts one router per area
from `src/routes/v1/` (sessions, presence, me, stats, keys, friends, events, leaderboard, users),
and staff endpoints live in `src/routes/staff.ts`. Sign-in (`auth.ts`), `/health` (`health.ts`)
and the `410` answers to ForkYou 1.x extensions (`legacy.ts`) sit beside them. Handlers stay thin
and call `src/services/`, so a new endpoint goes in its area's file and its logic in a service.

## Principles

1. **One origin for browsers.** The web app rewrites `/api/*` to the API. The session cookie is
   first-party, the API needs no CORS, and cross-site requests can't reach the cookie endpoints.
2. **The client is untrusted.** Extensions are open source and their requests can be forged. The
   server bounds what any account can claim (sessions can't overlap or lie in the future) instead of
   trying to authenticate the client binary. See [ADR 0002](adr/0002-no-request-signing.md) and
   [ADR 0004](adr/0004-overlap-based-plausibility.md).
3. **Retries are safe.** Every session carries a client-generated UUID. Re-sending is reported as a
   duplicate and never double-counts.
4. **Boring storage until it hurts.** Postgres only: no Redis, queues or rollup tables until a
   measured need ([ADR 0003](adr/0003-postgres-only.md)).
5. **Contract first.** Shapes and limits live in one place (`packages/shared`) and are documented in
   [api.md](api.md).

## Request flows

### Session ingestion

```mermaid
sequenceDiagram
  participant E as Extension
  participant A as API
  participant D as Postgres
  E->>A: POST /v1/sessions {sessions[]} + Bearer key
  A->>A: validate schema (shared Zod)
  A->>D: key hash lookup → user
  A->>D: BEGIN
  A->>D: pg_advisory_xact_lock(user)
  A->>D: find existing ids (duplicates)
  A->>A: reject future / too old / overlapping-in-batch
  A->>D: find stored sessions in the batch's time span
  A->>A: reject overlaps with stored sessions
  A->>D: INSERT … ON CONFLICT (id) DO NOTHING
  A->>D: COMMIT
  A-->>E: {accepted, duplicates, rejected[{id, reason}]}
  E->>E: drop accepted + duplicates + rejected from the local queue
```

The advisory lock serialises batches for the same user, so two concurrent uploads of overlapping
sessions can't both pass the overlap check.

### Login

1. Browser opens `/api/auth/github`. The API sets a short-lived `fy_oauth_state` cookie and
   redirects to GitHub.
2. GitHub redirects to `/api/auth/github/callback`. The API checks the state, exchanges the code,
   fetches the profile, and upserts the user by GitHub id.
3. The API creates a session (random 256-bit token; only its SHA-256 is stored), sets it as an
   `HttpOnly`, `SameSite=Lax` cookie (`__Host-fy_session` in production), and redirects to `/dashboard`,
   or back to the friend link or profile you started from (`?next=`, ADR 0017). Only those two
   shapes are accepted (`signInReturnSchema` in `packages/shared`), so it can't redirect elsewhere.
4. Sessions last 30 days and slide: use in the second half extends them.

### Presence

- While the user is active, the extension sends `POST /v1/presence {online: true, language}` every
  60 s; on idle, sign-out or exit it sends `{online: false}`. On blur it only stops the heartbeat,
  or you'd look offline whenever you switch to the board to see yourself.
- A user is **online** if `last_seen_at` is under 150 s old **and** they haven't signed off since.
  A crashed editor times out on its own.
- Users can hide their presence or the language shown with it (`/settings`).

### Friends

- Friendships are mutual ([ADR 0017](adr/0017-friends.md)): one person sends a request, the other
  accepts. Each pair is one `friendships` row; sending takes an advisory lock on the pair, so two
  people asking each other at once become friends rather than both waiting.
- Only the web app can read or change friends (`/v1/friends…`, cookie only), and sending is limited
  per UTC day (`FRIEND_REQUESTS_PER_DAY`), since there's no cap on friends. Blocks are the other guard
  against spam: a blocked person's requests, by name or link, answer like nobody's there.
- A friend link carries a random token, stored only as a SHA-256 hash like every token, and sent to
  the API in request bodies, never in a path. It reaches its owner even when their profile is off,
  because sharing it is their consent.
- **Live notifications** (`GET /v1/me/events`) are Server-Sent Events. Sending or accepting a request
  runs `pg_notify` in its transaction, so an event goes out only if it commits. Each API server
  holds one `LISTEN` connection (outside the pool) and passes events to that user's open streams
  (`EventHub` in `src/lib/events.ts`), so several servers work with no message broker (ADR 0003).
  If Postgres can't be reached at startup, `LISTEN` retries with backoff; once listening,
  postgres.js reconnects by itself. An open stream is an idle connection: memory, no queries. Each
  ends after an hour (the browser reconnects and signs in again), and on shutdown the server ends
  them all first, since `server.close` waits for every connection. Browsers reach it through the web's
  `/api` rewrite, which compresses responses: the stream says `Cache-Control: no-transform`, or the
  rewrite would hold every event until it ended. Whether Vercel streams it without buffering is to
  be checked once the API is hosted (#63), with a poll as the fallback (ADR 0017). On the web,
  `watchFriendEvents` (`src/lib/friend-events.ts`) keeps one stream open while the tab is visible,
  and `useFriendNotifications` in the account menu catches up on every `ready`.

### Reads

- **Stats** (`/v1/me/stats`): aggregated on request from `coding_sessions` for the signed-in user,
  bucketed by day in the viewer's time zone (sent by the browser, or for the profile's first week,
  the zone saved on the account and returned on `/v1/me`). Projects are private to the owner.
  Editors don't request it: their status bar asks `/v1/me/today` after every upload, which is one
  indexed sum, so the dashboard-only stats can afford heavier queries.
- **Leaderboard** (`/v1/leaderboard`): rolling 1/7/30-day windows, top 100. The query is the most
  expensive read, so requests never wait for it: the API caches each range in-process for 30 s,
  serves the stale copy while one background refresh runs, and warms all ranges at startup. Saving
  a row and a staff hide or show clear it. The web app keeps no copy of its own, which would hide
  those changes for another 30 s. Each refresh also ranks the same board at its comparison
  point (an hour or a day earlier) for the entries' `previousRank`, recomputed from the stored
  sessions rather than snapshotted ([ADR 0016](adr/0016-rank-history.md)). One query reads both
  windows in a single pass over `daily_stats`, and each partial day from raw sessions on its
  shorter side: the part inside the window, or the day's total minus the part outside it. That
  relies on `daily_stats` equalling the sum of the sessions (ADR 0006). Measurements:
  [performance.md](performance.md).
- **Profiles** (`/v1/users/:username`, [ADR 0012](adr/0012-public-profiles.md)): public, so a
  person's ranks are read from the cached boards rather than ranked again, and the rest (the week,
  the streak, badges) is a few indexed queries for that one user. Each profile is cached for 30 s,
  at most 5,000 of them since anyone can pick the names, and the cache is cleared whenever the
  leaderboard's is, so switching a profile off or a staff hide shows at once. A friend's view of a
  switched-off profile ([ADR 0017](adr/0017-friends.md)) needs their session, is built outside that
  cache and is sent `private, no-store`, so it can't reach anyone else. Everyone else gets a
  switched-off profile's private page from `/v1/users/:username/private`
  ([ADR 0019](adr/0019-private-profiles.md)): one indexed lookup, not kept in the server's cache so
  it shows the moment the switch goes off, and cached 30 s over HTTP.
- **Friends board** (`/v1/leaderboard/friends`): the leaderboard's query, limited to you and your
  friends (filtered inside the `daily_stats` scan, so it reads only their rows) and without the
  top-100 cut. It's per user, so it isn't cached; computed on request. Measurements:
  [performance.md](performance.md).

## Security summary

| Concern         | Approach                                                                                                      |
| --------------- | ------------------------------------------------------------------------------------------------------------- |
| Stolen database | Tokens and API keys are stored as SHA-256 hashes only                                                         |
| CSRF            | No CORS + same-origin proxy + `SameSite=Lax` cookies; API keys can't use cookie-only endpoints and vice versa |
| Inflated time   | Server-side plausibility: no overlapping or future sessions, bounded length and age                           |
| Key leaks       | `fy_` prefix (easy to spot in scans), per-device keys, revocation, `last_used_at`                             |
| Old 1.x clients | Legacy endpoints answer `410 Gone` with an update message                                                     |
| Staff misuse    | Three fixed roles, rank checks, cookie-only staff endpoints, an audit log of every action (ADR 0009)          |

## What's deliberately not here

Colleges, devlogs, work experience, "Wrapped", configurable roles/RBAC and non-GitHub logins were
cut from 2.0 to keep the core small and reliable. Add them back only with an ADR. Staff are the one
exception: three fixed roles, a super admin, admins and moderators
([ADR 0009](adr/0009-staff-roles.md)). Shareable stat cards aren't Wrapped: they're single images
of a user's own numbers, with no public link ([ADR 0010](adr/0010-share-cards.md)).
