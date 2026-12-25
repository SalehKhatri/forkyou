# Architecture

How the parts fit and requests flow. Why: [ADRs](adr/README.md); rules: [AGENTS.md](../AGENTS.md).

## Components

```mermaid
flowchart LR
  subgraph Web["apps/web (Next.js)"]
    Pages[Pages & components]
    Proxy["/api/* rewrite"]
  end
  VS["extensions/vscode"] -- "Bearer API key<br/>POST /v1/sessions, /v1/presence" --> Proxy
  Browser((Browser)) --> Pages
  Browser -- "cookie" --> Proxy
  Pages -- "server-side fetch,<br/>cookie forwarded" --> API["apps/api (Hono)"]
  Proxy --> API --> DB[(PostgreSQL)]
```

The **extension** turns editor activity into sessions, queues them on disk, uploads them and sends
presence ([extensions.md](extensions.md#presence)). The **API** authenticates, validates, stores and
computes stats, boards, badges and presence; only it touches the database. The **web** renders
pages, no business logic. **`packages/shared`** is the contract all three use ([api.md](api.md)).

## Principles

1. **One origin for browsers:** `/api/*` is rewritten to the API, so no CORS and a first-party
   cookie ([ADR 0021](adr/0021-architecture.md)).
2. **The client is untrusted:** the server bounds what any account can claim ([ADR
0022](adr/0022-trusting-clients.md), [tracking.md](tracking.md)).
3. **Retries are safe:** every session has a client-generated UUID; a re-send is a duplicate.
4. **Boring storage:** Postgres with one rollup table, `daily_stats`; no Redis, queues or new
   rollups without a measured need ([ADR 0023](adr/0023-data-and-speed.md)).

## Session ingestion

```mermaid
sequenceDiagram
  Extension->>API: POST /v1/sessions {sessions[]} + Bearer key
  API->>API: validate schema (shared Zod)
  API->>Postgres: key hash lookup → user
  API->>Postgres: BEGIN, advisory lock(user), find duplicate ids, then stored sessions in the span
  API->>API: reject future / too old / overlapping (in batch or stored)
  API->>Postgres: INSERT … ON CONFLICT (id) DO NOTHING, add rows to daily_stats, COMMIT
  API->>Postgres: award badges the upload earned
  API-->>Extension: {accepted: n, duplicates: n, rejected[{id, reason}]}
  Extension->>Extension: drop the whole batch it sent from the local queue
```

The lock and rollup are [`ingestSessions`](../apps/api/src/services/ingest.ts) (ADR 0023). A failed
badge award never fails the upload; the next upload or `db:award-badges` catches up (ADR 0026).

## Other flows

- **Web and login:** pages fetch the API server-side with the cookie forwarded; client code calls
  `/api/*`. Sign-in (`/api/auth/github`) upserts the user by GitHub id, stores only the SHA-256 of a
  random session token, sets an `HttpOnly`, `SameSite=Lax` cookie (`__Host-fy_session` in
  production) for 30 sliding days, and redirects to an allowed `?next=` path (the page that sent you
  to sign in) or else `/leaderboard`.
- **Friend events** (`GET /v1/me/events`) are Server-Sent Events. A write runs `pg_notify` in its
  transaction; each API server holds one `LISTEN` connection and passes events to that user's
  streams (`EventHub`, `src/lib/events.ts`), so several servers need no broker (ADR 0029).
- **Stats** (`/v1/me/stats`) are summed on request from `coding_sessions` in the viewer's time zone.
- **Leaderboard:** one query over `daily_stats` plus raw sessions for partial days, cached 30 s in
  the API and refreshed in the background (ADR 0023); the friends board runs it per user, uncached.
- **Profiles:** ranks from the cached boards, the rest a few indexed queries; cached 30 s, at most
  5,000 (ADR 0029). Numbers: [performance.md](performance.md).

## Security summary

| Concern      | Approach                                                                                                      |
| ------------ | ------------------------------------------------------------------------------------------------------------- |
| CSRF         | No CORS + same-origin proxy + `SameSite=Lax` cookies; API keys can't use cookie-only endpoints and vice versa |
| Key leaks    | `fy_` prefix (easy to spot in scans), per-device keys, revocation, `last_used_at`                             |
| Staff misuse | Three fixed roles, rank checks, cookie-only staff endpoints, an audit log of every action (ADR 0024)          |

## What's deliberately not here

Features cut from 2.0 (colleges, devlogs, work experience, "Wrapped", configurable roles, non-GitHub
logins) come back only with an ADR; see [AGENTS.md](../AGENTS.md) → Don'ts.
