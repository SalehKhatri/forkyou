# Data model

Defined in `apps/api/src/db/schema.ts`; migrations in `apps/api/drizzle/`. The diagram and the
index table are generated from the latest migration's snapshot by `scripts/docs/gen-data-model.mjs`.

<!-- generated:data-model-diagram start: run `pnpm docs:gen`, don't edit by hand -->

```mermaid
erDiagram
  users |o--o{ admin_actions : actor_id
  users |o--o{ admin_actions : target_id
  users ||--o{ api_keys : user_id
  users ||--o{ auth_sessions : user_id
  users ||--o{ coding_sessions : user_id
  users ||--o{ daily_stats : user_id
  users ||--o{ friend_blocks : blocker_id
  users ||--o{ friend_blocks : blocked_id
  users ||--o{ friendships : user_a
  users ||--o{ friendships : user_b
  users ||--o{ user_badges : user_id
  admin_actions {
    uuid id PK "default gen_random_uuid()"
    uuid actor_id FK "null"
    uuid target_id FK "null"
    text action
    jsonb details "default '{}'::jsonb"
    timestamptz created_at "default now()"
  }
  api_keys {
    uuid id PK "default gen_random_uuid()"
    uuid user_id FK
    text name
    text key_hash UK
    text key_prefix
    timestamptz last_used_at "null"
    timestamptz revoked_at "null"
    timestamptz created_at "default now()"
  }
  auth_sessions {
    text id PK
    uuid user_id FK
    timestamptz expires_at
    timestamptz created_at "default now()"
  }
  coding_sessions {
    uuid id PK
    uuid user_id FK
    timestamptz started_at
    timestamptz ended_at
    integer duration_seconds
    text language
    text project "null"
    text editor
    integer lines_added "default 0"
    integer lines_removed "default 0"
    timestamptz received_at "default now()"
  }
  daily_stats {
    uuid user_id PK, FK
    date day PK
    text language PK
    integer seconds
  }
  friend_blocks {
    uuid blocker_id PK, FK
    uuid blocked_id PK, FK
    timestamptz created_at "default now()"
  }
  friendships {
    uuid user_a PK, FK
    uuid user_b PK, FK
    uuid requested_by
    text status
    timestamptz created_at "default now()"
    timestamptz accepted_at "null"
    timestamptz accept_seen_at "null"
  }
  user_badges {
    uuid user_id PK, FK
    text badge PK
    integer tier PK
    timestamptz earned_at
    timestamptz seen_at "null"
  }
  users {
    uuid id PK "default gen_random_uuid()"
    bigint github_id UK
    text username UK
    text name "null"
    text avatar_url "null"
    boolean show_presence "default true"
    boolean show_language "default true"
    boolean show_moment_badges "default false"
    boolean profile_public "default true"
    text time_zone "null"
    text row_style "default 'plain'"
    text title "null"
    text[] pinned_badges "default '{}'::text[]"
    timestamptz last_seen_at "null"
    timestamptz offline_at "null"
    text presence_language "null"
    text presence_editor "null"
    timestamptz leaderboard_hidden_at "null"
    text leaderboard_hidden_reason "null"
    boolean leaderboard_hidden_reason_visible "default false"
    date friend_requests_day "null"
    integer friend_requests_sent "default 0"
    text friend_link_hash UK "null"
    timestamptz friend_link_created_at "null"
    text staff_role "null"
    timestamptz created_at "default now()"
    timestamptz updated_at "default now()"
  }
```

<!-- generated:data-model-diagram end -->

## Tables

**`users`**: one row per GitHub account. Identity is `github_id`; `username` follows GitHub renames
on each login. If a username moves to a different GitHub account, the stale row becomes
`<username>~<github_id>` until that person logs in again. Presence lives here (`last_seen_at`,
`offline_at`, `presence_language`, `presence_editor`) because it's a single small row per user.
`leaderboard_hidden_at` and `leaderboard_hidden_reason` are set by staff to keep an account off the
leaderboard ([ADR 0024](adr/0024-moderation-and-staff.md)); the reason is in the user's data export and, if staff
choose (`leaderboard_hidden_reason_visible`), on their dashboard.
`staff_role` is `moderator`, `admin` or null, set by a super admin
([ADR 0024](adr/0024-moderation-and-staff.md)). Super admins aren't stored: `SUPER_ADMIN_GITHUB_IDS`
overrides this column. `show_moment_badges` (default false) lets others see the user's moment
badges, and `profile_public` (default true) turns their public profile on
([ADR 0030](adr/0030-profiles-and-friends.md)). `time_zone` is the IANA zone from their latest
`/v1/me/stats?tz=` request, null until then. The zone is used for the badges' local days,
nights, mornings and weeks, the days of the public profile's streak, and your own profile's first
week, drawn on the server ([ADR 0026](adr/0026-badges-rows-and-time-zone.md)); it's never shown to anyone else (only
your own `/v1/me` returns it). Profiles and staff routes find an account by name in any case,
so `users_username_lower_idx` indexes `lower(username)`. `row_style` (default `plain`), `title` and
`pinned_badges` (up to three badge ids) are the user's leaderboard row
([ADR 0026](adr/0026-badges-rows-and-time-zone.md)), checked against their badges when saved. The ids come from the catalogues in `packages/shared`, so they're never
renamed; one the catalogue no longer knows reads as the default.

`friend_requests_day` and `friend_requests_sent` count the friend requests the user sent on one UTC
day, for the daily limit (`FRIEND_REQUESTS_PER_DAY`, [ADR 0030](adr/0030-profiles-and-friends.md)). It's a
counter rather than a count of `friendships` rows, because cancelling or declining a request deletes
its row, and the limit has to hold anyway. `friend_link_hash` and `friend_link_created_at` are left from
friend links, which [ADR 0030](adr/0030-profiles-and-friends.md) removed: the SHA-256 of an old link's
token and when it was made. Nothing writes them, and `schema.ts` no longer names them, so the
running API works once they're gone. The export still shows the date, read through `to_jsonb` so it
gives null after the drop. The next `pnpm db:generate` drops both: ship that migration only once the
release without them is deployed, since migrations run as the API starts and the older API must
work on the newer schema.

**`friendships`**: friendships and friend requests (ADR 0030), one row per pair. `user_a` is always
the smaller id (a check constraint), so a pair can't be stored twice in either order. `requested_by`
is whoever asked; `status` is `pending` until the other person accepts, then `accepted` with
`accepted_at` set. `accept_seen_at` is when the person who asked saw that it was accepted (null until
then), so the web says "ada accepted your friend request" once. Declining or cancelling a request, and removing a friend, deletes the row, so
nothing records that it happened. Sending a request locks the pair (an advisory lock) and reads its
row `for update`, so two people asking each other at once become friends instead of both waiting,
and a request crossing a cancel never acts on a row that's gone. The primary key finds a user's
rows as `user_a`; `friendships_user_b_idx` finds them as `user_b`. Hidden accounts keep their rows:
moderation keeps them off boards, not out of friends.

**`friend_blocks`**: who has blocked whom (ADR 0030). Blocking deletes the pair's `friendships` row,
under the same pair lock as sending, so a request racing a block can't slip in after it. A row is
written only for someone the blocker can already see (a public profile or a switched-off one's
private page, or a request or friendship between them), so the blocked list never reveals an
account hidden by staff. Checks
during a request use the primary key; `friend_blocks_blocked_idx` serves the cascade when the
blocked account is deleted.

**`user_badges`**: one row per badge tier a user has earned (ADR 0026). `badge` is an id from the
catalogue in `packages/shared/src/badges.ts`, so ids are never renamed. `tier` counts from 1; for
Anniversary it's the year number. Rows are only ever added: a later rule change doesn't take a badge
away, and rows go only with the account. `seen_at` is set once the web has celebrated the badge.

Badges are awarded after each upload and rank badges every hour in the background. How each rule
reads its data is in `awardBadgesForUpload`'s doc comment (`apps/api/src/services/badges.ts`); why,
in [ADR 0026](adr/0026-badges-rows-and-time-zone.md).

**`admin_actions`**: the audit log of staff writes (ADR 0024). Each row has who acted, on whom, the
`action` and its `details`: `staff.appoint` (`role`, `previousRole`), `staff.remove`
(`previousRole`), `leaderboard.hide` (`reason`, `showReason`), `leaderboard.show`
(`previousReason`), `keys.revoke` (`count`) and `review.dismiss` (`note`, if given). The review
queue reads the newest `review.dismiss` per account to decide which flags it has already covered. `created_at` comes from the API's clock, not the database's, so it has
millisecond precision and the audit cursor matches it exactly. The `leaderboard` CLI writes no audit
rows: it runs with direct database access, which can bypass any record anyway.

**`auth_sessions`**: browser logins. The primary key is the SHA-256 of the cookie token. 30-day
sliding expiry. Expired rows are deleted when they're next presented, and the API deletes the rest
at startup and every hour (`deleteExpiredAuthSessions`).

**`api_keys`**: editor credentials. Only `key_hash` is stored; `key_prefix` (`fy_xxxx`) is for
display. Revoking sets `revoked_at`, which keeps history for `last_used_at`.

**`daily_stats`**: seconds per user, UTC day and language (`day` is the UTC day the session
started), rolled up from `coding_sessions` so the
leaderboard doesn't have to add up millions of sessions ([ADR 0023](adr/0023-data-and-speed.md)).
`ingestSessions` updates it in the same transaction that inserts sessions, from the rows actually
inserted. `pnpm --filter @forkyou/api db:rebuild-rollups` recomputes it from scratch.

**`coding_sessions`**: the fact table. `id` is generated by the client, so a re-sent session is a
duplicate, not a second row. Indexed on `(user_id, started_at)` for per-user reads and on
`started_at` for leaderboard windows. File paths are deliberately not stored.

**Deleting an account** (`DELETE /v1/me`) deletes the `users` row; `on delete cascade` removes its
`auth_sessions`, `api_keys`, `coding_sessions`, `daily_stats`, `user_badges`, and `friendships` and
`friend_blocks` on either side. Rows in `admin_actions` that
mention the account stay, so the staff record stays complete, but their `actor_id` or `target_id`
becomes null, so they no longer say who.

## Indexes and checks

Every index, unique constraint and check. Indexes match real queries.

<!-- generated:data-model-constraints start: run `pnpm docs:gen`, don't edit by hand -->

| Table             | Name                                | Definition                                                      |
| ----------------- | ----------------------------------- | --------------------------------------------------------------- |
| `admin_actions`   | `admin_actions_created_idx`         | `index (created_at)`                                            |
| `api_keys`        | `api_keys_key_hash_unique`          | `unique (key_hash)`                                             |
| `api_keys`        | `api_keys_user_idx`                 | `index (user_id)`                                               |
| `auth_sessions`   | `auth_sessions_user_idx`            | `index (user_id)`                                               |
| `coding_sessions` | `coding_sessions_user_started_idx`  | `index (user_id, started_at)`                                   |
| `coding_sessions` | `coding_sessions_started_idx`       | `index (started_at)`                                            |
| `coding_sessions` | `coding_sessions_duration_positive` | `check ("duration_seconds" > 0)`                                |
| `coding_sessions` | `coding_sessions_end_after_start`   | `check ("ended_at" > "started_at")`                             |
| `daily_stats`     | `daily_stats_day_idx`               | `index (day)`                                                   |
| `friend_blocks`   | `friend_blocks_blocked_idx`         | `index (blocked_id)`                                            |
| `friend_blocks`   | `friend_blocks_not_self`            | `check ("blocker_id" <> "blocked_id")`                          |
| `friendships`     | `friendships_user_b_idx`            | `index (user_b)`                                                |
| `friendships`     | `friendships_ordered`               | `check ("user_a" < "user_b")`                                   |
| `friendships`     | `friendships_requester`             | `check ("requested_by" in ("user_a", "user_b"))`                |
| `friendships`     | `friendships_status_valid`          | `check ("status" in ('pending', 'accepted'))`                   |
| `friendships`     | `friendships_accepted_at`           | `check (("status" = 'accepted') = ("accepted_at" is not null))` |
| `user_badges`     | `user_badges_tier_positive`         | `check ("tier" > 0)`                                            |
| `users`           | `users_github_id_unique`            | `unique (github_id)`                                            |
| `users`           | `users_username_unique`             | `unique (username)`                                             |
| `users`           | `users_friend_link_hash_unique`     | `unique (friend_link_hash)`                                     |
| `users`           | `users_username_lower_idx`          | `index (lower("username"))`                                     |
| `users`           | `users_staff_role_valid`            | `check ("staff_role" in ('moderator', 'admin'))`                |

<!-- generated:data-model-constraints end -->

## Invariants

| Invariant                                                                        | Enforced by                                                  |
| -------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| A user's sessions never overlap (beyond 2 s edge tolerance)                      | `ingestSessions` under a per-user advisory lock              |
| `ended_at > started_at`, `duration_seconds > 0`                                  | Check constraints                                            |
| A session id is stored at most once                                              | Primary key + `ON CONFLICT DO NOTHING`                       |
| One user per GitHub id; usernames unique                                         | Unique constraints + `upsertGithubUser`                      |
| No plaintext secrets at rest                                                     | Only hashes kept: session tokens, API keys, old friend links |
| `daily_stats` equals the sum of `coding_sessions` per user, UTC day and language | `ingestSessions` (same transaction); `rebuildDailyStats`     |
| One `friendships` row per pair, whoever asked                                    | `user_a < user_b` check + primary key + pair lock            |

Because sessions never overlap, a user's total time over any window can't exceed the wall-clock
length of that window. That's the core anti-cheat property.

## Changing the schema

Edit `schema.ts` and run `pnpm db:generate` ([AGENTS.md](../AGENTS.md)). Migrations
run when the API container starts ([deployment.md](deployment.md)) and must be rollback-safe
([AGENTS.md](../AGENTS.md) → Contract and data). Why the leaderboard reads `daily_stats`
and stats read raw sessions: [ADR 0023](adr/0023-data-and-speed.md); measurements:
[performance.md](performance.md).
