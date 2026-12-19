# Data model

Defined in `apps/api/src/db/schema.ts`; migrations in `apps/api/drizzle/`.

```mermaid
erDiagram
  users ||--o{ auth_sessions : has
  users ||--o{ api_keys : has
  users ||--o{ coding_sessions : records
  users ||--o{ daily_stats : "rolled up into"
  users |o--o{ admin_actions : "acts / is acted on"
  users ||--o{ user_badges : earns
  users ||--o{ friendships : "is in"
  users ||--o{ friend_blocks : "blocks / is blocked"
  users {
    uuid id PK
    bigint github_id UK
    text username UK
    bool show_presence
    bool show_language
    bool show_moment_badges
    bool profile_public
    text time_zone "IANA, null until known"
    text row_style "id from ROW_STYLES"
    text title "id from TITLES, or null"
    text[] pinned_badges "up to 3 badge ids"
    timestamptz last_seen_at
    timestamptz offline_at
    timestamptz leaderboard_hidden_at
    text staff_role "moderator | admin | null"
    date friend_requests_day "UTC day of the count below"
    int friend_requests_sent
    text friend_link_hash UK "sha256(link token), null when off"
    timestamptz friend_link_created_at
  }
  friend_blocks {
    uuid blocker_id PK
    uuid blocked_id PK
    timestamptz created_at
  }
  friendships {
    uuid user_a PK "the smaller id"
    uuid user_b PK
    uuid requested_by "user_a or user_b"
    text status "pending | accepted"
    timestamptz created_at
    timestamptz accepted_at "null while pending"
    timestamptz accept_seen_at "when the asker saw it"
  }
  admin_actions {
    uuid id PK
    uuid actor_id FK "null once deleted"
    uuid target_id FK "null once deleted"
    text action
    jsonb details
    timestamptz created_at
  }
  auth_sessions {
    text id PK "sha256(cookie token)"
    uuid user_id FK
    timestamptz expires_at
  }
  api_keys {
    uuid id PK
    uuid user_id FK
    text key_hash UK "sha256(key)"
    text key_prefix
    timestamptz revoked_at
  }
  coding_sessions {
    uuid id PK "client-generated"
    uuid user_id FK
    timestamptz started_at
    timestamptz ended_at
    int duration_seconds
    text language
    text project
    text editor
  }
  user_badges {
    uuid user_id PK
    text badge PK "id from BADGES"
    int tier PK
    timestamptz earned_at
    timestamptz seen_at
  }
  daily_stats {
    uuid user_id PK
    date day PK "UTC day of session start"
    text language PK
    int seconds
  }
```

## Tables

**`users`**: one row per GitHub account. Identity is `github_id`; `username` follows GitHub renames
on each login. If a username moves to a different GitHub account, the stale row becomes
`<username>~<github_id>` until that person logs in again. Presence lives here (`last_seen_at`,
`offline_at`, `presence_language`, `presence_editor`) because it's a single small row per user.
`leaderboard_hidden_at` and `leaderboard_hidden_reason` are set by the maintainer to keep an account
off the leaderboard ([ADR 0007](adr/0007-leaderboard-moderation.md)); the reason is in the user's data export and, if the maintainer chooses
(`leaderboard_hidden_reason_visible`), on their dashboard ([ADR 0008](adr/0008-moderation-reason-visibility.md)).
`staff_role` is `moderator`, `admin` or null, set by a super admin
([ADR 0009](adr/0009-staff-roles.md)). Super admins aren't stored: `SUPER_ADMIN_GITHUB_IDS`
overrides this column. `show_moment_badges` (default false) lets others see the user's moment
badges, and `profile_public` (default true) turns their public profile on
([ADR 0012](adr/0012-public-profiles.md)). `time_zone` is the IANA zone from their latest
`/v1/me/stats?tz=` request, null until then. The zone is used for the badges' local days,
nights, mornings and weeks ([ADR 0014](adr/0014-badges.md)), the days of the public profile's
streak, and your own profile's first week, drawn on the server ([ADR 0020](adr/0020-saved-time-zone-for-your-week.md)); it's never shown to anyone else
(only your own `/v1/me` returns it). Profiles and staff routes find an account by name in any case,
so `users_username_lower_idx` indexes `lower(username)`. `row_style` (default `plain`), `title` and
`pinned_badges` (up to three badge ids) are the user's leaderboard row
([ADR 0015](adr/0015-row-styles.md)), checked against their badges when saved. The ids come from the catalogues in `packages/shared`, so they're never
renamed; one the catalogue no longer knows reads as the default.

`friend_requests_day` and `friend_requests_sent` count the friend requests the user sent on one UTC
day, for the daily limit (`FRIEND_REQUESTS_PER_DAY`, [ADR 0017](adr/0017-friends.md)). It's a
counter rather than a count of `friendships` rows, because cancelling or declining a request deletes
its row, and the limit has to hold anyway. `friend_link_hash` is the SHA-256 of the user's friend
link token (unique, null while they have no link), and `friend_link_created_at` when they made it.
Making a new link replaces the hash, so the old link stops working; the token itself is never
stored.

**`friendships`**: friendships and friend requests (ADR 0017), one row per pair. `user_a` is always
the smaller id (a check constraint), so a pair can't be stored twice in either order. `requested_by`
is whoever asked; `status` is `pending` until the other person accepts, then `accepted` with
`accepted_at` set. `accept_seen_at` is when the person who asked saw that it was accepted (null until
then), so the web says "ada accepted your friend request" once. Declining or cancelling a request, and removing a friend, deletes the row, so
nothing records that it happened. Sending a request locks the pair (an advisory lock) and reads its
row `for update`, so two people asking each other at once become friends instead of both waiting,
and a request crossing a cancel never acts on a row that's gone. The primary key finds a user's
rows as `user_a`; `friendships_user_b_idx` finds them as `user_b`. Hidden accounts keep their rows:
moderation keeps them off boards, not out of friends.

**`friend_blocks`**: who has blocked whom (ADR 0017). Blocking deletes the pair's `friendships` row,
under the same pair lock as sending, so a request racing a block can't slip in after it. A row is
written only for someone the blocker can already see (a public profile or a switched-off one's
private page, or a request or friendship between them), so the blocked list never reveals an
account hidden by staff. Checks
during a request use the primary key; `friend_blocks_blocked_idx` serves the cascade when the
blocked account is deleted.

**`user_badges`**: one row per badge tier a user has earned (ADR 0014). `badge` is an id from the
catalogue in `packages/shared/src/badges.ts`, so ids are never renamed. `tier` counts from 1; for
Anniversary it's the year number. Rows are only ever added: a later rule change doesn't take a badge
away, and rows go only with the account. `seen_at` is set once the web has celebrated the badge.

Badges are awarded after each upload (`awardBadgesForUpload` in `src/services/badges.ts`), and each
rule runs only when the new sessions could change it. Hours and Polyglot read `daily_stats`, which
is enough because they count UTC weeks and all-time totals. The rules on local days (streaks,
Perfect week, Weekend warrior, Comeback, Anniversary, Marathon) and local hours (Night owl, Early
bird) can't come from a UTC-day rollup, so they read `coding_sessions` in the user's time zone. The
streak-style rules read it only when an upload brings a day with no earlier coding, so at most once
a day per user. The cost is measured in `docs/performance.md`.

The rank badges come from ranking every finished UTC calendar week from `daily_stats`, ranked like
the leaderboard, with hidden accounts left out (`awardRankBadges` in `src/services/rank-badges.ts`).
Recomputing every week gives Top 10 its week counts without a snapshot table. The API does it every
hour in the background, so a week's badges arrive within an hour of Monday 00:00 UTC. It keeps the
result in memory for the progress shown by `GET /v1/me/badges`.

**`admin_actions`**: the audit log of staff writes (ADR 0009). Each row has who acted, on whom, the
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

**`daily_stats`**: seconds per user, UTC day and language, rolled up from `coding_sessions` so the
leaderboard doesn't have to add up millions of sessions ([ADR 0006](adr/0006-daily-stats-rollup.md)).
`ingestSessions` updates it in the same transaction that inserts sessions, from the rows actually
inserted. `pnpm --filter @forkyou/api db:rebuild-rollups` recomputes it from scratch.

**`coding_sessions`**: the fact table. Indexed on `(user_id, started_at)` for per-user reads and on
`started_at` for leaderboard windows. File paths are deliberately not stored.

**Deleting an account** (`DELETE /v1/me`) deletes the `users` row; `on delete cascade` removes its
`auth_sessions`, `api_keys`, `coding_sessions`, `daily_stats`, `user_badges`, and `friendships` and
`friend_blocks` on either side. Rows in `admin_actions` that
mention the account stay, so the staff record stays complete, but their `actor_id` or `target_id`
becomes null, so they no longer say who.

## Invariants

| Invariant                                                                        | Enforced by                                                      |
| -------------------------------------------------------------------------------- | ---------------------------------------------------------------- |
| A user's sessions never overlap (beyond 2 s edge tolerance)                      | `ingestSessions` under a per-user advisory lock                  |
| `ended_at > started_at`, `duration_seconds > 0`                                  | Check constraints                                                |
| A session id is stored at most once                                              | Primary key + `ON CONFLICT DO NOTHING`                           |
| One user per GitHub id; usernames unique                                         | Unique constraints + `upsertGithubUser`                          |
| No plaintext secrets at rest                                                     | Only hashes stored for session tokens, API keys and friend links |
| `daily_stats` equals the sum of `coding_sessions` per user, UTC day and language | `ingestSessions` (same transaction); `rebuildDailyStats`         |
| One `friendships` row per pair, whoever asked                                    | `user_a < user_b` check + primary key + pair lock                |

Because sessions never overlap, a user's total time over any window can't exceed the wall-clock
length of that window. That's the core anti-cheat property.

## Migrations

1. Edit `schema.ts`.
2. `pnpm db:generate` writes SQL to `apps/api/drizzle/` and updates `drizzle/meta`.
3. Review the SQL, then commit both.
4. Migrations run automatically when the API container starts (`dist/db/migrate.js`).

Never edit a migration that has been merged. Write a new one. For destructive changes (dropping a
column the running version still reads), split into two deploys: stop using it, then drop it.

## Growth plan

Personal stats are computed from `coding_sessions` on read; the `(user_id, started_at)` index keeps
them fast. The leaderboard reads the `daily_stats` rollup, so its cost grows with users × days
rather than with sessions. Measurements: [performance.md](performance.md).
