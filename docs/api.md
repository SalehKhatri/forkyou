# API reference

The limits, endpoint index and request shapes are generated from the code by
`apps/api/scripts/gen-api-docs.ts` (`pnpm docs:gen`); the rest is hand-written.

Base URL: `https://forkyou.dev/api` in production (through the web proxy), or the API host
directly (`http://localhost:4000` locally). Paths below are relative to the base.

The source of truth for every shape and limit is `packages/shared`. This page explains them.

## Authentication

| Method         | Used by                    | How                                                    |
| -------------- | -------------------------- | ------------------------------------------------------ |
| API key        | Editor extensions, scripts | `Authorization: Bearer fy_…`. Create keys in Settings. |
| Session cookie | The web app                | Set by the GitHub login flow. Browsers only.           |

Each endpoint accepts only the credentials named in its heading. An API key can't manage API keys,
and a browser cookie can't upload sessions.

## Caching

Every endpoint behind an API key or cookie sends `Cache-Control: private, no-store`, refusals
included, so a shared cache never hands one caller's answer to another
(`apps/api/test/cache-control.test.ts` checks it). Only these answer the same for everyone, and may
be cached:

| Endpoint                          | `Cache-Control`                                                                           |
| --------------------------------- | ----------------------------------------------------------------------------------------- |
| `GET /v1/leaderboard`             | `public, max-age=30`                                                                      |
| `GET /v1/presence/online`         | `public, max-age=15`                                                                      |
| `GET /v1/users/:username`         | `public, max-age=30` signed out; `private, no-store` signed in (blocks change the answer) |
| `GET /v1/users/:username/private` | `public, max-age=30` signed out; `private, no-store` signed in                            |

The rest send none: errors from the public endpoints, unknown routes, `GET /`, `GET /health`, the
`/auth` endpoints and the `410` answers to ForkYou 1.x extensions.

## Errors

Every non-2xx response has this shape:

```json
{
  "error": {
    "code": "invalid_request",
    "message": "✖ Too big: expected number to be <=900 → at sessions[0].durationSeconds"
  }
}
```

| Status | `code`                  | Meaning                                                                        |
| ------ | ----------------------- | ------------------------------------------------------------------------------ |
| 400    | `invalid_request`       | Body or query failed validation. `message` says where.                         |
| 400    | `http_error`            | Hono rejected the request before validation, e.g. a body that isn't valid JSON |
| 400    | `confirmation_mismatch` | `DELETE /v1/me`: the typed username didn't match                               |
| 400    | `cannot_friend_self`    | A friend request to yourself, or with your own link                            |
| 400    | `cannot_block_self`     | Blocking yourself                                                              |
| 400    | `locked`                | `PATCH /v1/me/row`: a choice you haven't unlocked                              |
| 400    | `moment_badges_hidden`  | `PATCH /v1/me/row`: a moment badge choice while hidden                         |
| 401    | `unauthorized`          | Missing, unknown or revoked credentials                                        |
| 403    | `forbidden`             | Staff endpoint, and your role doesn't allow it                                 |
| 403    | `outranked`             | Staff action on yourself or on equal or higher staff                           |
| 403    | `blocked_you`           | A friend request to someone who blocked you                                    |
| 404    | `not_found`             | Unknown route or resource (including another user's key)                       |
| 409    | `already_friends`       | A friend request to someone who's already your friend                          |
| 409    | `blocked`               | A friend request to someone you've blocked                                     |
| 410    | `extension_outdated`    | A ForkYou 1.x endpoint. The client must update.                                |
| 413    | `payload_too_large`     | Body too large (sessions: 512 KB)                                              |
| 429    | `friend_request_limit`  | Today's friend requests are used up (see Limits)                               |
| 429    | `too_many_streams`      | Too many live-event streams open for you (see Limits)                          |
| 503    | `oauth_unconfigured`    | GitHub login isn't configured on this server                                   |
| 500    | `internal`              | Bug. Logged with a request id.                                                 |

## Limits

Every constant in `packages/shared/src/constants.ts`. Changing one is a contract change
([Versioning](#versioning)). Length and range limits on single fields are
in [Request shapes](#request-shapes).

<!-- generated:api-limits start: run `pnpm docs:gen`, don't edit by hand -->

| Constant                       | Value                                | Meaning                                                                                                                                                                                       |
| ------------------------------ | ------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `LIMITS.maxSessionsPerBatch`   | 500                                  | Max sessions per POST /v1/sessions request.                                                                                                                                                   |
| `LIMITS.maxSessionSeconds`     | 900                                  | Max length of a single session. Extensions split longer stretches of work.                                                                                                                    |
| `LIMITS.maxSessionAgeDays`     | 7                                    | Sessions older than this are rejected (stale offline queues).                                                                                                                                 |
| `LIMITS.clockSkewSeconds`      | 60                                   | Tolerated clock skew between client and server.                                                                                                                                               |
| `LIMITS.maxLinesPerSession`    | 100000                               | Max lines added/removed recorded for one session.                                                                                                                                             |
| `FRIEND_REQUESTS_PER_DAY`      | 20                                   | Friend requests one person can send per UTC day. There's no cap on friends or on pending requests; this only stops someone flooding strangers.                                                |
| `MAX_EVENT_STREAMS_PER_USER`   | 5                                    | Live-event streams (`GET /v1/me/events`) one person may hold open on one API server: a few tabs and devices, not thousands of idle connections from one account.                              |
| `FRIEND_NOTIFICATIONS_PAGE`    | 500                                  | Acceptances one catch-up (`GET /v1/friends/notifications`) lists, and one "seen" call takes, so whatever one page shows can be marked seen in one call; mark them and ask again for the rest. |
| `PRESENCE.heartbeatSeconds`    | 60                                   | Clients send a heartbeat this often while the user is active.                                                                                                                                 |
| `PRESENCE.onlineWindowSeconds` | 150                                  | A user is online if their last heartbeat is newer than this.                                                                                                                                  |
| `EDITORS`                      | ["vscode","jetbrains","vim","other"] | The `editor` values a session or presence update may send.                                                                                                                                    |
| `STATS_RANGES`                 | ["7d","30d","365d"]                  | The `range` values your stats take: the last 7, 30 or 365 days.                                                                                                                               |
| `LEADERBOARD_RANGES`           | ["day","week","month"]               | The boards: the last 24 hours, 7 days and 30 days.                                                                                                                                            |
| `LEADERBOARD_SIZE`             | 100                                  | Entries on each public board. The friends board has no cap.                                                                                                                                   |
| `RANK_CHANGE_HOURS.day`        | 1                                    | How far back each board looks for rank movement: the 24-hour board compares with an hour ago, the 7- and 30-day boards with yesterday. The API ranks that moment; the web labels it.          |
| `RANK_CHANGE_HOURS.week`       | 24                                   | How far back each board looks for rank movement: the 24-hour board compares with an hour ago, the 7- and 30-day boards with yesterday. The API ranks that moment; the web labels it.          |
| `RANK_CHANGE_HOURS.month`      | 24                                   | How far back each board looks for rank movement: the 24-hour board compares with an hour ago, the 7- and 30-day boards with yesterday. The API ranks that moment; the web labels it.          |
| `STAFF_ROLES`                  | ["moderator","admin","super_admin"]  | Staff roles, least trusted first. Admins and moderators are appointed; super admins come from the server's configuration.                                                                     |
| `APPOINTABLE_STAFF_ROLES`      | ["moderator","admin"]                | The roles staff can appoint: every role but super admin.                                                                                                                                      |

<!-- generated:api-limits end -->

## Endpoint index

Every route the API serves, read from `apps/api/src/routes/`. The sections below explain each one.

<!-- generated:api-endpoints start: run `pnpm docs:gen`, don't edit by hand -->

| Method | Path                                           | Auth                 | Validates                                                               |
| ------ | ---------------------------------------------- | -------------------- | ----------------------------------------------------------------------- |
| GET    | `/`                                            | public               | —                                                                       |
| GET    | `/health`                                      | public               | —                                                                       |
| GET    | `/auth/github`                                 | public               | —                                                                       |
| GET    | `/auth/github/callback`                        | public               | —                                                                       |
| POST   | `/auth/logout`                                 | public               | —                                                                       |
| GET    | `/v1/staff/members`                            | staff: `viewStaff`   | —                                                                       |
| PUT    | `/v1/staff/members/:username`                  | staff: `manageStaff` | json: [`staffAppointSchema`](#staffappointschema)                       |
| DELETE | `/v1/staff/members/:username`                  | staff: `manageStaff` | —                                                                       |
| GET    | `/v1/staff/leaderboard-hidden`                 | staff: `review`      | —                                                                       |
| PUT    | `/v1/staff/users/:username/leaderboard-hidden` | staff: `moderate`    | json: [`leaderboardHideSchema`](#leaderboardhideschema)                 |
| DELETE | `/v1/staff/users/:username/leaderboard-hidden` | staff: `moderate`    | —                                                                       |
| DELETE | `/v1/staff/users/:username/display-name`       | staff: `moderate`    | json: [`displayNameResetSchema`](#displaynameresetschema)               |
| GET    | `/v1/staff/signup-sources`                     | staff: `review`      | —                                                                       |
| GET    | `/v1/staff/overview`                           | staff: `review`      | —                                                                       |
| GET    | `/v1/staff/review-queue`                       | staff: `review`      | —                                                                       |
| POST   | `/v1/staff/users/:username/review-dismiss`     | staff: `moderate`    | json: [`reviewDismissSchema`](#reviewdismissschema)                     |
| GET    | `/v1/staff/users`                              | staff: `review`      | query: [`staffUserSearchSchema`](#staffusersearchschema)                |
| GET    | `/v1/staff/users/:username`                    | staff: `review`      | query: [`staffUserQuerySchema`](#staffuserqueryschema)                  |
| POST   | `/v1/staff/users/:username/revoke-keys`        | staff: `revokeKeys`  | —                                                                       |
| GET    | `/v1/staff/audit`                              | staff: `readAudit`   | query: [`auditQuerySchema`](#auditqueryschema)                          |
| POST   | `/v1/sessions`                                 | API key              | json: [`sessionBatchSchema`](#sessionbatchschema)                       |
| POST   | `/v1/presence`                                 | API key              | json: [`presenceInputSchema`](#presenceinputschema)                     |
| GET    | `/v1/presence/online`                          | public               | —                                                                       |
| GET    | `/v1/me`                                       | API key or cookie    | —                                                                       |
| DELETE | `/v1/me`                                       | cookie               | json: [`accountDeleteSchema`](#accountdeleteschema)                     |
| GET    | `/v1/me/export`                                | cookie               | —                                                                       |
| PATCH  | `/v1/me/settings`                              | cookie               | json: [`settingsUpdateSchema`](#settingsupdateschema)                   |
| POST   | `/v1/me/welcome`                               | cookie               | json: [`welcomeSchema`](#welcomeschema)                                 |
| PATCH  | `/v1/me/row`                                   | cookie               | json: [`rowUpdateSchema`](#rowupdateschema)                             |
| GET    | `/v1/me/today`                                 | API key or cookie    | query: [`todayQuerySchema`](#todayqueryschema)                          |
| GET    | `/v1/me/stats`                                 | API key or cookie    | query: [`statsQuerySchema`](#statsqueryschema)                          |
| GET    | `/v1/me/badges`                                | API key or cookie    | —                                                                       |
| POST   | `/v1/me/badges/seen`                           | cookie               | json: [`badgesSeenSchema`](#badgesseenschema)                           |
| GET    | `/v1/keys`                                     | cookie               | —                                                                       |
| POST   | `/v1/keys`                                     | cookie               | json: [`apiKeyCreateSchema`](#apikeycreateschema)                       |
| DELETE | `/v1/keys/:id`                                 | cookie               | param                                                                   |
| GET    | `/v1/friends`                                  | cookie               | —                                                                       |
| GET    | `/v1/friends/status/:username`                 | cookie               | —                                                                       |
| GET    | `/v1/friends/notifications`                    | cookie               | —                                                                       |
| POST   | `/v1/friends/notifications/seen`               | cookie               | json: [`friendNotificationsSeenSchema`](#friendnotificationsseenschema) |
| POST   | `/v1/friends/requests`                         | cookie               | json: [`friendRequestSchema`](#friendrequestschema)                     |
| POST   | `/v1/friends/requests/:username/accept`        | cookie               | —                                                                       |
| DELETE | `/v1/friends/requests/:username`               | cookie               | —                                                                       |
| POST   | `/v1/friends/blocks`                           | cookie               | json: [`friendBlockSchema`](#friendblockschema)                         |
| DELETE | `/v1/friends/blocks/:username`                 | cookie               | —                                                                       |
| DELETE | `/v1/friends/:username`                        | cookie               | —                                                                       |
| GET    | `/v1/me/events`                                | cookie               | —                                                                       |
| GET    | `/v1/leaderboard`                              | public               | query: [`leaderboardQuerySchema`](#leaderboardqueryschema)              |
| GET    | `/v1/leaderboard/friends`                      | cookie               | query: [`leaderboardQuerySchema`](#leaderboardqueryschema)              |
| GET    | `/v1/users/:username`                          | public               | param                                                                   |
| GET    | `/v1/users/:username/private`                  | public               | param                                                                   |
| GET    | `/activities/sync`                             | public               | —                                                                       |
| POST   | `/activities/sync`                             | public               | —                                                                       |
| PUT    | `/activities/sync`                             | public               | —                                                                       |
| GET    | `/verify-key`                                  | public               | —                                                                       |
| POST   | `/verify-key`                                  | public               | —                                                                       |
| PUT    | `/verify-key`                                  | public               | —                                                                       |
| GET    | `/user/status`                                 | public               | —                                                                       |
| POST   | `/user/status`                                 | public               | —                                                                       |
| PUT    | `/user/status`                                 | public               | —                                                                       |
| GET    | `/ping`                                        | public               | —                                                                       |
| POST   | `/ping`                                        | public               | —                                                                       |
| PUT    | `/ping`                                        | public               | —                                                                       |

<!-- generated:api-endpoints end -->

## Endpoints

Each endpoint's auth and request fields are in the [Endpoint index](#endpoint-index) and
[Request shapes](#request-shapes); its caching is in [Caching](#caching). Usernames in paths match
in any case, as on GitHub (`/v1/staff/users/Rook` finds `rook`); responses use the stored spelling.

### `POST /v1/sessions` (API key)

Uploads closed coding sessions. Body: [`sessionBatchSchema`](#sessionbatchschema). Response `200`:

```json
{ "accepted": 1, "duplicates": 0, "rejected": [{ "id": "…", "reason": "overlaps_existing" }] }
```

`accepted` and `duplicates` are counts. One bad session never rejects the batch; only schema errors
do (`400`). **On `200`, clients drop every session they sent**, and retry only on network errors or
5xx. Once stored, the sessions earn any badges due ([ADR 0026](adr/0026-badges-rows-and-time-zone.md));
that never changes the response or fails the upload.

| Rejection reason    | Meaning                                                          | Client action                |
| ------------------- | ---------------------------------------------------------------- | ---------------------------- |
| `future_start`      | Session ends after server time + `LIMITS.clockSkewSeconds`       | Drop; check the device clock |
| `too_old`           | Started more than `LIMITS.maxSessionAgeDays` ago                 | Drop                         |
| `overlaps_in_batch` | Overlaps an earlier session in the same batch                    | Drop                         |
| `overlaps_existing` | Overlaps a session already stored (e.g. another editor was open) | Drop                         |

### `POST /v1/presence` (API key)

Body: [`presenceInputSchema`](#presenceinputschema) → `204`. Send `online: true` every
`PRESENCE.heartbeatSeconds` while the user is active, and `online: false` on idle, sign-out or
exit. On blur, stop the heartbeat instead: `online: false` would hide the user whenever they switch
to the board.

### `GET /v1/presence/online` (public)

Up to 100 users, most recent first, each shown as their privacy settings allow.

```json
{
  "count": 12,
  "users": [{ "username": "ada", "avatarUrl": null, "language": "rust", "lastSeenAt": "…" }]
}
```

### `GET /v1/leaderboard?range=day|week|month` (public)

Rolling 24 h / 7 d / 30 d windows. Top `LEADERBOARD_SIZE`, ties broken by username. Accounts hidden
by staff ([ADR 0024](adr/0024-moderation-and-staff.md)) are left out.

```json
{
  "range": "week",
  "entries": [
    {
      "rank": 1,
      "username": "ada",
      "avatarUrl": null,
      "totalSeconds": 5400,
      "topLanguage": "rust",
      "online": true,
      "style": "ember",
      "title": "streak-keeper",
      "badges": [{ "badge": "polyglot", "tier": 2 }],
      "previousRank": 4,
      "hasProfile": true
    }
  ]
}
```

| Field                      | Meaning                                                                                                                                                                                                                                                                                                                                                         | Missing (older server) |
| -------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------- |
| `displayName`              | The name the user chose, shown beside the username, never alone ([ADR 0032](adr/0032-display-names.md)); `null` if they haven't set one                                                                                                                                                                                                                         | `null`                 |
| `style`, `title`, `badges` | The row the user chose ([ADR 0026](adr/0026-badges-rows-and-time-zone.md)): an id from `ROW_STYLES`, one from `TITLES` or `null`, and up to three pinned badges at their best tier. Never changes the ranking. Anything from a moment badge is left out while the user doesn't show those, so the row falls back to `plain`, no title and their other pins.     | `plain`, `null`, `[]`  |
| `previousRank`             | Rank on the same board at its comparison point, `RANK_CHANGE_HOURS` ago ([ADR 0023](adr/0023-data-and-speed.md)). Recomputed from the stored sessions, by the same rules, among everyone visible, so it can be above 100 for someone who climbed onto the board, and a late upload can change it after the fact. `null`: no time in that window, so show "new". | unknown: no movement   |
| `hasProfile`               | The row can link to `/u/<username>` ([ADR 0030](adr/0030-profiles-and-friends.md)). Always `true` on the public board: the link leads to a public profile or a switched-off profile's private page.                                                                                                                                                             | `false`: no link       |

### `GET /v1/users/:username` (public)

Someone's public profile ([ADR 0030](adr/0030-profiles-and-friends.md)): only what the board already
shows, plus their current streak. Sent with `X-Robots-Tag: noindex`. With a friend's session
cookie, a switched-off profile answers `200` with the same shape. Someone the owner blocked gets
`404`, and `…/private` gives them the page saying so. An account hidden by staff is `404` here for
everyone, its friends included.

```json
{
  "username": "ada",
  "displayName": "Ada Lovelace",
  "avatarUrl": null,
  "boards": [
    { "range": "day", "rank": 3, "totalSeconds": 7200, "previousRank": 5 },
    { "range": "week", "rank": 1, "totalSeconds": 54000, "previousRank": 1 }
  ],
  "week": { "totalSeconds": 54000, "topLanguage": "rust" },
  "codingNow": { "language": "rust" },
  "streak": 12,
  "badges": [{ "badge": "kindling", "tier": 1 }, { "badge": "polyglot", "tier": 2 }],
  "row": {
    "style": "ember",
    "title": "streak-keeper",
    "badges": [{ "badge": "polyglot", "tier": 2 }]
  }
}
```

| Field         | Meaning                                                                                                   |
| ------------- | --------------------------------------------------------------------------------------------------------- |
| `displayName` | The name they chose to show beside their username, or `null` ([ADR 0032](adr/0032-display-names.md))      |
| `boards`      | Each board they're in the top 100 of, exactly as `GET /v1/leaderboard` has them                           |
| `week`        | The last 7 days, the week board's window, whether they're on it or not                                    |
| `codingNow`   | `null` unless they're online and show their presence; `language` is `null` while they hide it             |
| `streak`      | Consecutive days with any coding in their saved time zone (UTC until known), so the same for every viewer |
| `badges`      | Every badge earned, at its highest tier, in catalogue order; moment badges only while they show them      |
| `row`         | Their row as the board draws it                                                                           |

Never included: projects, days and hours, lines changed, editors, the name or email from GitHub,
or the time zone itself. `404 not_found` for no such account, a switched-off profile (unless you're
their friend) and an account hidden by staff, all alike (on `…/private`, a hidden account's
accepted friends get `unavailable` instead). `400 invalid_request` for a name longer
than 39 characters (GitHub's limit), here and on `…/private`.

### `GET /v1/users/:username/private` (public)

The page a switched-off profile shows everyone ([ADR 0030](adr/0030-profiles-and-friends.md)): who
they are, as the board shows them, and nothing else. Ask for it after `GET /v1/users/:username`
answers `404`. Sent with `X-Robots-Tag: noindex`.

```json
{ "username": "ada", "avatarUrl": "https://avatars.githubusercontent.com/u/1" }
```

Someone the owner blocked gets it for any profile, public or not, with `"blockedYou": true` (added
later: read missing as `false`). `displayName` is the name the board shows beside theirs, or `null`
(added later: read missing as `null`).

An account hidden by staff answers its accepted friends (not a pending request) with
`{ username, avatarUrl, "unavailable": true }`, without a display name, and nothing about why
([ADR 0030](adr/0030-profiles-and-friends.md), decision 13; added later: read missing as `false`).
A signed-in answer is sent `private, no-store`.

`404 not_found` for no such account, a public profile and an account hidden by staff, all alike,
to everyone else, also to someone a hidden account blocked.

### `GET /v1/me` (API key or cookie)

The current user. Extensions use it to check a key during setup.

```json
{
  "id": "…",
  "username": "ada",
  "name": "Ada",
  "avatarUrl": "…",
  "showPresence": true,
  "showLanguage": true,
  "leaderboardHidden": false,
  "leaderboardHiddenReason": null,
  "staffRole": null,
  "showMomentBadges": false,
  "profilePublic": true,
  "presenceLanguage": "typescript",
  "row": { "style": "ember", "title": "streak-keeper", "pinnedBadges": ["kindling", "polyglot"] },
  "timeZone": "Europe/Berlin",
  "createdAt": "…"
}
```

`staffRole`, `presenceLanguage` and `timeZone` are only ever returned for you. Fields added after
the first 2.0 release may be missing from older servers; read a missing one as the last column says.

| Field                     | Meaning                                                                                                                                                                                                                 | Missing       |
| ------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------- |
| `leaderboardHidden`       | Staff keep the account off the public leaderboard ([ADR 0024](adr/0024-moderation-and-staff.md)); stats and uploads are unaffected                                                                                      | `false`       |
| `leaderboardHiddenReason` | The reason, if staff chose to show it, else `null`                                                                                                                                                                      | `null`        |
| `staffRole`               | Your staff role: `"moderator"`, `"admin"`, `"super_admin"` or `null` ([ADR 0024](adr/0024-moderation-and-staff.md))                                                                                                     | `null`        |
| `showMomentBadges`        | Others may see your moment badges (Night owl, Early bird, Weekend warrior, Marathon). Off by default ([ADR 0026](adr/0026-badges-rows-and-time-zone.md))                                                                | `false`       |
| `presenceLanguage`        | The language your editor last sent to `POST /v1/presence`, or `null`. "Coding right now" shows it next to your name while `showLanguage` is on                                                                          | `null`        |
| `row`                     | Your row on the board as you chose it ([ADR 0026](adr/0026-badges-rows-and-time-zone.md)). Others may see less of it (see `GET /v1/leaderboard`)                                                                        | the plain row |
| `profilePublic`           | Your public profile is on (default; [ADR 0030](adr/0030-profiles-and-friends.md)). Off, friends still get it from `GET /v1/users/:username`; everyone else gets `404` there and your page from `…/private`              | `true`        |
| `displayName`             | The name you chose to show beside your username, or `null` ([ADR 0032](adr/0032-display-names.md)). Apart from `name`, which is GitHub's, private, and replaced at every sign-in                                        | `null`        |
| `welcomed`                | You've finished the welcome step, saved or skipped (`POST /v1/me/welcome`)                                                                                                                                              | `true`        |
| `timeZone`                | The zone saved for your badges: the last `tz` a `GET /v1/me/stats` request sent, or `null` until one has. The profile uses it to draw your first week on the server ([ADR 0026](adr/0026-badges-rows-and-time-zone.md)) | `null`        |

### `PATCH /v1/me/row` (cookie)

Sets your row on the board. Body: [`rowUpdateSchema`](#rowupdateschema) → the updated user. A
`null` title removes it; `pinnedBadges: []` unpins all, and a badge may be pinned once. Every
choice must be unlocked by a badge you've earned (`ROW_STYLES` and `TITLES` in `packages/shared`).
Either the whole patch is saved or none of it:

| Error                      | When                                                                                           |
| -------------------------- | ---------------------------------------------------------------------------------------------- |
| `400 locked`               | You haven't earned what unlocks it: "Earn Top 10 to use the Gold style"                        |
| `400 moment_badges_hidden` | It comes from a moment badge, "Show my moment badges" is off, and it isn't already on your row |
| `400 invalid_request`      | An unknown id, more than three pins, or the same badge twice                                   |

### `PATCH /v1/me/settings` (cookie)

Body: [`settingsUpdateSchema`](#settingsupdateschema) → the updated user. Changes show on the
board and on profiles at once. `displayName` is tidied (trimmed, runs of spaces made one) and must
be 1 to 40 letters, marks, numbers, punctuation and spaces, with nothing that reads as a link
(`DISPLAY_NAME_MAX` and `displayNameSchema` in `packages/shared`); anything else is
`400 invalid_request` and saves nothing. `null` clears it.

### `POST /v1/me/welcome` (cookie)

Marks the welcome step done, saved or skipped ([ADR 0032](adr/0032-display-names.md)) → `204`.
Body: [`welcomeSchema`](#welcomeschema), `{}` or `{ "heardFrom": "github" }` with one of
`HEARD_FROM`. Where you heard adds one to a count per month and source, stored with no user id and
written five answers at a time (answers still waiting when the API stops are lost), and only from the request that first finishes the step for an account made in the last
24 hours (`HEARD_FROM_WINDOW_MS`): a second tab or an older account adds nothing. Not in the export,
since nothing in it is yours.

### `GET /v1/me/today?tz=<IANA zone>` (API key or cookie)

Seconds coded today, a calendar day in `tz`; an unknown zone is a `400`. It counts the same
sessions as the last entry of `days` in `/v1/me/stats`, in one cheap query. Editors show it in the
status bar and ask after every upload, so use this rather than the full stats.

```json
{ "day": "2026-11-20", "seconds": 5400 }
```

### `GET /v1/me/stats?range=7d|30d|365d&tz=<IANA zone>[&project=…][&language=…][&streak=false]` (API key or cookie)

Query: [`statsQuerySchema`](#statsqueryschema). An unknown `tz` is a `400`. A `tz` the request
sends is saved as your time zone for badges ([ADR 0026](adr/0026-badges-rows-and-time-zone.md));
the `UTC` default isn't. Every figure covers the same calendar days in `tz`: today and the 6, 29
or 364 days before it. A session counts toward the day it started. `days` is dense (one entry per
day, oldest first, zero-filled). Languages and projects return the top 20.

```json
{
  "range": "7d",
  "totalSeconds": 14460,
  "days": [{ "day": "2026-11-10", "seconds": 0 }],
  "languages": [{ "language": "python", "seconds": 3360 }],
  "projects": [{ "project": "forkyou", "seconds": 6900 }],
  "heatmap": [[0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 300, 600, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]],
  "streak": { "current": 4, "longest": 19 },
  "highlights": {
    "activeDays": 5,
    "dailyAverageSeconds": 2892,
    "bestDay": { "day": "2026-11-14", "seconds": 6900 }
  },
  "editors": [{ "editor": "vscode", "seconds": 14460 }],
  "lines": { "added": 1840, "removed": 620 }
}
```

| Field        | Meaning                                                                                                                                                                                                                                                                |
| ------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `heatmap`    | Seconds per local weekday and hour: 7 rows (Monday first) of 24; the example shows one. A session is split across the hours it spans: 10:55–11:10 adds 300 to 10:00 and 600 to 11:00. Rounded to the second, so cells can differ from `totalSeconds` by a few seconds. |
| `streak`     | Consecutive local days with any coding over **all time**, not just `range`. Today isn't over, so a streak that reached yesterday is still `current`.                                                                                                                   |
| `highlights` | `activeDays`: days in the range with any coding. `dailyAverageSeconds` averages over those days only. `bestDay` has the most time (the earliest on a tie), or is `null`.                                                                                               |
| `editors`    | Every editor, most time first                                                                                                                                                                                                                                          |
| `lines`      | Lines added and removed in the range                                                                                                                                                                                                                                   |

These five fields came after 2.0; `packages/shared` gives them empty defaults for older servers.

**Filters.** `project` and `language` narrow every figure, the streak included, to sessions with
exactly that value; they combine (`/v1/me/stats?range=30d&project=forkyou&language=rust`). Sessions
only have a project when the editor sends one (`forkyou.sendProjectName`). An empty value is a
`400`; a name with no sessions returns empty figures. Older servers ignore filters.

**Skipping the streak.** `streak=false` leaves `streak` out. It's the one figure that reads your
whole history and is the same for every `range`, so a client that has it skips it (the profile
switching tabs, the share dialog's year). Absent or `true` includes it; any other value
(`streak=maybe`) is a `400`. Older servers ignore it. Don't parse a `streak=false` answer with
`statsResponseSchema`, whose default would fill in a streak of 0; its type is `StatsWithoutStreak`.

### `GET /v1/me/badges` (API key or cookie)

Your badges ([ADR 0026](adr/0026-badges-rows-and-time-zone.md)): every tier you've earned, oldest
first, and your progress on each badge in `BADGES` (`packages/shared/src/badges.ts`).

```json
{
  "earned": [
    { "badge": "night-owl", "tier": 2, "earnedAt": "2026-11-16T01:12:00.000Z", "seen": false }
  ],
  "progress": [
    { "badge": "night-owl", "value": 31, "next": 100 },
    { "badge": "marathon", "value": 12.4, "next": null },
    { "badge": "anniversary", "value": 41, "next": 100 }
  ]
}
```

`seen` is `false` until the web has celebrated the tier (`POST /v1/me/badges/seen`). `value` is in
the badge's `unit` (days in a row, hours, nights, weeks in the top 10, …), rounded down to one
decimal; `next` is the next tier's threshold, or `null` once every tier is earned. Anniversary's
`value` is this year's active days and its `next` is always `100`. Rank progress counts finished
UTC calendar weeks, and is at most an hour old.

### `POST /v1/me/badges/seen` (cookie)

Body: [`badgesSeenSchema`](#badgesseenschema) → `204`. Marks those tiers celebrated, so the web
shows each once. A tier already seen keeps its time.

### `DELETE /v1/me` (cookie)

Deletes the account and everything stored for it: coding sessions, the daily rollup, badges, API
keys and browser logins. Body: [`accountDeleteSchema`](#accountdeleteschema); `confirm` must repeat
the username exactly, so an account is never deleted by accident. `204` clears the session cookie.
`400 confirmation_mismatch` if `confirm` isn't the username.

### `GET /v1/me/export` (cookie)

Everything ForkYou stores about you, as a JSON download
(`Content-Disposition: attachment; filename="forkyou-<username>-<date>.json"`). Shape:
`accountExportSchema` in `packages/shared`.

```json
{
  "exportedAt": "2026-11-18T09:00:00.000Z",
  "user": { "id": "…", "username": "ada", "githubId": 1, "timeZone": "Europe/Berlin", "…": "…" },
  "badges": [{ "badge": "night-owl", "tier": 2, "earnedAt": "…", "seenAt": null }],
  "apiKeys": [{ "id": "…", "name": "Laptop", "prefix": "fy_ab12", "revokedAt": null, "…": "…" }],
  "sessions": [
    { "id": "…", "startedAt": "…", "durationSeconds": 420, "language": "rust", "…": "…" }
  ],
  "friends": [{ "username": "linus", "status": "friends", "since": "…" }],
  "blocked": [{ "username": "ken", "since": "…" }]
}
```

| Field                | Meaning                                                                                                                                                                                                                                                                                                                                                                                  |
| -------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `user`               | The `/v1/me` response plus `githubId`, the rest of the latest presence, the time zone saved for badges and the public streak (`null` until a stats request sent one), and `friendLinkCreatedAt`, always `null` since friend links are gone (kept for clients that read it). `leaderboardHiddenReason` is always filled in when hidden, even if the dashboard doesn't show it (ADR 0024). |
| `badges`             | Every tier you've earned, oldest first                                                                                                                                                                                                                                                                                                                                                   |
| `friends`, `blocked` | Your friends and requests either way (`friends`, `incoming`, `outgoing`) with when, and the people you've blocked ([ADR 0030](adr/0030-profiles-and-friends.md)). Added later: read missing as `[]`.                                                                                                                                                                                     |

`user.welcomedAt` is when you finished the welcome step, or `null`.

Never included: API key and login token hashes, or where you heard about ForkYou (only an
anonymous count is kept).

### Friends (cookie)

Friendships are mutual: one person asks, the other accepts
([ADR 0030](adr/0030-profiles-and-friends.md)).

| Endpoint                                     | Body / response                                                                                                                                                                                                                                                                                 |
| -------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /v1/friends/status/:username`           | `{ status }`: `none`, `outgoing`, `incoming`, `friends`, `blocked` (you blocked them), `blocked_you` (they blocked you; added later) or `self`, for a profile's "Add friend" button. `none` for an unknown name and a staff-hidden account.                                                     |
| `GET /v1/friends`                            | `{ friends, incoming, outgoing, blocked, link }`. The lists are `[{ username, avatarUrl, since }]`, newest first; `since` is when you became friends, the request was sent, or you blocked them. `link` is always `null`: friend links are gone ([ADR 0030](adr/0030-profiles-and-friends.md)). |
| `POST /v1/friends/requests`                  | `{ username }` → `201 { "status": "pending" }`, or `200 { "status": "friends" }` if they had already asked you, which accepts theirs.                                                                                                                                                           |
| `POST /v1/friends/requests/:username/accept` | `204`, or `404` if they haven't asked you                                                                                                                                                                                                                                                       |
| `DELETE /v1/friends/requests/:username`      | Declines their request or cancels yours: `204`, or `404` if no request waits between you. Nobody is told.                                                                                                                                                                                       |
| `DELETE /v1/friends/:username`               | Ends the friendship, from either side: `204`, or `404` if you aren't friends. Nobody is told.                                                                                                                                                                                                   |
| `POST /v1/friends/blocks`                    | `{ username }` → `200 { "blocked": true }` once they're blocked: any friendship or request between you ends and they can't ask again. They're told when they next act. `false` when nothing was stored (see **Blocks** below for both).                                                         |
| `DELETE /v1/friends/blocks/:username`        | Unblocks: `204`. Nothing comes back; you'd both have to ask again.                                                                                                                                                                                                                              |

| Rule            | Behaviour                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Requests        | Asking again while your request waits changes nothing and isn't counted. Refused with `404` for an unknown account, `400 cannot_friend_self`, `409 already_friends`, `409 blocked` when you've blocked them (unblock first), `403 blocked_you` when they blocked you, and `429 friend_request_limit` past `FRIEND_REQUESTS_PER_DAY` that UTC day. Cancelled requests still count; accepting someone by asking them back doesn't.                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| Blocks          | A block shows to the person blocked ([ADR 0030](adr/0030-profiles-and-friends.md)): asking you answers `403 blocked_you`, and your profile shows them only your private page with `blockedYou`. A staff-hidden account still answers like an unknown name, block or not. Your own block is checked first, so someone blocking you back never changes what you see. A block is stored only on someone you can already see (a public profile or a switched-off one's private page, anyone with a request or friendship with you, or someone you've already blocked). For an unknown name, or a staff-hidden account with nothing between you, it stores nothing and answers `{ "blocked": false }`, alike for both, so neither the answer nor your blocked list can find hidden accounts. Blocking from a request or a friend's row always takes. `400 cannot_block_self` for yourself. |
| Hidden accounts | A staff-hidden account answers a request or block by name like an unknown one, unless it already asked you: then asking back accepts. It can still send requests. Accept, decline and remove answer the same `404` for an unknown name as for someone with nothing between you. Who sees what: [ADR 0030](adr/0030-profiles-and-friends.md), [ADR 0024](adr/0024-moderation-and-staff.md).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |

### `GET /v1/leaderboard/friends?range=day|week|month` (cookie)

Your friends board ([ADR 0030](adr/0030-profiles-and-friends.md)): you and your friends, ranked by
the public board's rules, so a friend's time is the same number on both. Same shape as
`GET /v1/leaderboard`, except:

- **No top-100 cut:** everyone among you with time in the window is on it. There's no cap on
  friends, so none on the entries.
- **Hidden accounts are left out,** except you: your own friends board always shows you.
- **No `previousRank` yet:** clients read it as unknown and show no movement.
- **`hasProfile`** is `true` for every friend (friends see each other's profiles even when switched
  off), and for your own row unless staff have hidden you (then your profile answers `404`).

### Live friend notifications (cookie)

Friend requests and acceptances arrive within a second while the site is open
([ADR 0030](adr/0030-profiles-and-friends.md)), as
[Server-Sent Events](https://html.spec.whatwg.org/multipage/server-sent-events.html):

```text
GET /v1/me/events

event: ready
data: {}

event: friend_request
data: {"username":"ada","avatarUrl":"https://avatars.githubusercontent.com/u/1"}

event: friend_accepted
data: {"username":"linus","avatarUrl":null}

: keep-alive
```

| Topic       | Behaviour                                                                                                                                                                                                                                                                        |
| ----------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Events      | `ready` comes first, once the stream is subscribed. `friend_request`: someone asked you. `friend_accepted`: someone accepted your request, or asked you back. The data is only who, as their profile shows them (`friendEventDataSchema`); read a missing `avatarUrl` as `null`. |
| Lifetime    | A comment every 25 s keeps proxies from closing an idle stream. The session is checked once, at open, and the server ends the stream after an hour, so a signed-out tab stops getting events; `EventSource` reconnects and signs in again by itself.                             |
| Headers     | `Cache-Control: private, no-store, no-transform` and `X-Accel-Buffering: no`, so proxies pass each event on at once: one that compressed the stream (the web app's `/api` rewrite would) holds every event until the stream ends.                                                |
| Catching up | Open it only while the page is visible. Call `GET /v1/friends/notifications` on every `ready` and whenever the tab comes back: events sent while no stream was open (or while the server was reconnecting to Postgres) aren't kept.                                              |
| Limit       | `429 too_many_streams` past `MAX_EVENT_STREAMS_PER_USER` open at once                                                                                                                                                                                                            |

| Endpoint                              | Body / response                                                                                                                                                                              |
| ------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /v1/friends/notifications`       | `{ incoming, accepted }`: how many requests wait for you, and `[{ username, avatarUrl }]` who accepted yours since you last looked, oldest first, one `FRIEND_NOTIFICATIONS_PAGE` at a time. |
| `POST /v1/friends/notifications/seen` | Body: [`friendNotificationsSeenSchema`](#friendnotificationsseenschema), the acceptances you showed → `204`. Only those are marked seen, so a later one is still listed next time.           |

### API keys (cookie)

| Endpoint              | Body / response                                                                                    |
| --------------------- | -------------------------------------------------------------------------------------------------- |
| `GET /v1/keys`        | `[{ id, name, prefix, lastUsedAt, createdAt }]`, active keys only                                  |
| `POST /v1/keys`       | `{ name }` → `201 { id, name, prefix, lastUsedAt, createdAt, key }`. **`key` is shown only once.** |
| `DELETE /v1/keys/:id` | `204`, or `404` if it isn't yours or is already revoked                                            |

### Auth (browser)

| Endpoint                         |                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| -------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /auth/github?next=&prompt=` | Starts the OAuth flow (redirect). `next` is where to come back to: only a profile (`/u/<username>`), the friends board (`/leaderboard?range=<window>&board=friends`), `/dashboard`, `/settings` or `/friends`, matched by `signInReturnSchema`; anything else is ignored, so it can't send you to another site. `prompt=select_account` asks GitHub for its account picker, to sign in with another account; any other value is ignored. |
| `GET /auth/github/callback`      | OAuth callback → sets the session cookie → redirects to `next` if one was given, else `/leaderboard` (`SIGN_IN_HOME`) (or `/login?error=…`)                                                                                                                                                                                                                                                                                              |
| `POST /auth/logout`              | `204`. Deletes the session and clears the cookie.                                                                                                                                                                                                                                                                                                                                                                                        |

### Staff (cookie, staff only)

Staff tools ([ADR 0024](adr/0024-moderation-and-staff.md)). An API key gets `401`, even a super
admin's. Below the "Role" (the least trusted role allowed): `403 forbidden`. Staff can't act on their own
account or on staff ranked at or above them: `403 outranked`. Super admins are set with
`SUPER_ADMIN_GITHUB_IDS` and can't be appointed or removed through the API.

| Endpoint                                              | Role        | Response                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| ----------------------------------------------------- | ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /v1/staff/members`                               | moderator   | `[{ username, avatarUrl, role }]`, most trusted first: staff ranked at or below you, so admins see admins and moderators and super admins see everyone                                                                                                                                                                                                                                                                                                  |
| `PUT /v1/staff/members/:username`                     | super admin | `{ username, avatarUrl, role }`. `404` if they've never signed in.                                                                                                                                                                                                                                                                                                                                                                                      |
| `DELETE /v1/staff/members/:username`                  | super admin | `204`, or `404` if they aren't staff                                                                                                                                                                                                                                                                                                                                                                                                                    |
| `GET /v1/staff/leaderboard-hidden`                    | moderator   | `[{ username, hiddenAt, reason, reasonVisible }]`, oldest first                                                                                                                                                                                                                                                                                                                                                                                         |
| `PUT /v1/staff/users/:username/leaderboard-hidden`    | moderator   | `204`. Hiding again replaces the reason. Takes effect on the public board at once, takes the account off the review queue, and follows the CLI's rules ([ADR 0024](adr/0024-moderation-and-staff.md)).                                                                                                                                                                                                                                                  |
| `DELETE /v1/staff/users/:username/leaderboard-hidden` | moderator   | `204` (takes effect at once), or `404` if the account isn't hidden                                                                                                                                                                                                                                                                                                                                                                                      |
| `DELETE /v1/staff/users/:username/display-name`       | moderator   | `204`. Body `{ reason }`. Clears their display name ([ADR 0032](adr/0032-display-names.md)), recording `display_name.reset` with the reason but not the name; `404` if they have none. They may set a new one.                                                                                                                                                                                                                                          |
| `GET /v1/staff/signup-sources`                        | moderator   | `{ months: [{ month: "2026-10", counts: { github: 10, reddit: null } }] }`: where people heard about ForkYou, finished months only, newest first. Each count is rounded down to a multiple of 5; under 5 is `null`.                                                                                                                                                                                                                                     |
| `GET /v1/staff/overview`                              | moderator   | `{ generatedAt, users: { total, staff, hiddenFromLeaderboard }, activeUsers: { today, week, month }, onlineNow, days: [{ day, signups, activeUsers, seconds }], languages, editors }`. Refreshed after a minute, so up to about 6 minutes old. UTC days from the `daily_stats` rollup: `days` is the last 30, zero-filled; `languages` the top 10 over 30 days; `editors` the last 7 days. `onlineNow` counts only people who allow being shown online. |
| `GET /v1/staff/review-queue`                          | moderator   | `[{ username, avatarUrl, weekSeconds, flags }]`, most time this week first. Refreshed after a minute, so up to about 6 minutes old.                                                                                                                                                                                                                                                                                                                     |
| `POST /v1/staff/users/:username/review-dismiss`       | moderator   | `204`. Records `review.dismiss` and hides the flags whose evidence began before it. A new unbroken stretch after it brings the account back; a jump only if still there once the 7-day window starts after it.                                                                                                                                                                                                                                          |
| `GET /v1/staff/users`                                 | moderator   | `[{ username, avatarUrl, staffRole, hidden, lastSeenAt }]`. Names starting with `q` first, then names containing it, each most recently seen first; without `q`, the most recently seen accounts.                                                                                                                                                                                                                                                       |
| `GET /v1/staff/users/:username`                       | moderator   | Profile (with `displayName`), `staffRole`, `leaderboard` (hidden, reason, visibility), `apiKeys` (active count, last use), `recent` seconds (24 h / 7 d / 30 d), `stats` as in `/v1/me/stats` with `projects` always `[]`, and `streak`, `badges` and `row` as their public profile shows them. Never project names, their time zone, API keys or token hashes. Any staff member can look up any account: looking isn't acting.                         |
| `POST /v1/staff/users/:username/revoke-keys`          | admin       | `{ "revoked": 2 }`. Revokes every active key at once; the user makes a new one in Settings. `0` changes and records nothing.                                                                                                                                                                                                                                                                                                                            |
| `GET /v1/staff/audit`                                 | admin       | `{ entries: [{ id, action, actor, target, details, createdAt }], next }`, newest first: every staff write. `actor` and `target` are usernames, or `null` once deleted. Pass `next` back as `before` for older entries; it's `null` on the last page. A `before` the API didn't make is a `400`.                                                                                                                                                         |

**Review queue:** accounts (not already hidden) with a pattern worth a human look over the last 7
days. Nothing happens to a flagged account; staff decide. Thresholds: `REVIEW` in
`apps/api/src/services/review.ts`.

| `kind`        | Flagged when                                                                                        | Fields                               |
| ------------- | --------------------------------------------------------------------------------------------------- | ------------------------------------ |
| `no_breaks`   | 8 hours or more with no gap between sessions longer than 10 minutes                                 | `from`, `to`, `seconds` (the span)   |
| `sudden_jump` | 20 hours or more in the last 7 UTC days, and at least 5× their average week over the 3 weeks before | `weekSeconds`, `baselineWeekSeconds` |

### `GET /`

`200 {"name":"ForkYou API","docs":"<this page on GitHub>"}`, for anyone who opens the API's address.

### `GET /health`

`200 {"status":"ok"}`, or `503 {"status":"degraded","db":"unreachable"}` if the database is
unreachable. Never cached: the check is one `select 1`, so monitors can ping it as often as they
like, and a cached answer would hide an outage.

### ForkYou 1.x paths

`GET`, `POST` and `PUT` on `/activities/sync`, `/verify-key`, `/user/status` and `/ping` answer
`410 extension_outdated` ([extensions.md → Migrating from 1.x](extensions.md#migrating-from-1x)).

## Request shapes

What each validated body or query accepts, from its Zod schema in
`packages/shared/src/schemas/` (one file per area).

<!-- generated:api-requests start: run `pnpm docs:gen`, don't edit by hand -->

### `accountDeleteSchema`

Used by `DELETE /v1/me`.

| Field     | Type   | Required | Rules |
| --------- | ------ | -------- | ----- |
| `confirm` | string | yes      |       |

### `apiKeyCreateSchema`

Used by `POST /v1/keys`.

| Field  | Type   | Required | Rules                       |
| ------ | ------ | -------- | --------------------------- |
| `name` | string | yes      | min length 1, max length 64 |

### `auditQuerySchema`

Used by `GET /v1/staff/audit`.

| Field    | Type    | Required | Rules                  |
| -------- | ------- | -------- | ---------------------- |
| `before` | string  | no       | max length 100         |
| `limit`  | integer | no       | ≥ 1, ≤ 200, default 50 |

### `badgesSeenSchema`

Used by `POST /v1/me/badges/seen`.

| Field           | Type                     | Required | Rules                                        |
| --------------- | ------------------------ | -------- | -------------------------------------------- |
| `tiers`         | object[]                 | yes      | min items 1, max items 100, see fields below |
| `tiers[].badge` | string, one of 20 values | yes      |                                              |
| `tiers[].tier`  | integer                  | yes      | > 0                                          |

### `displayNameResetSchema`

Used by `DELETE /v1/staff/users/:username/display-name`.

| Field    | Type   | Required | Rules                        |
| -------- | ------ | -------- | ---------------------------- |
| `reason` | string | yes      | min length 1, max length 500 |

### `friendBlockSchema`

Used by `POST /v1/friends/blocks`.

| Field      | Type   | Required | Rules                       |
| ---------- | ------ | -------- | --------------------------- |
| `username` | string | yes      | min length 1, max length 39 |

### `friendNotificationsSeenSchema`

Used by `POST /v1/friends/notifications/seen`.

| Field       | Type     | Required | Rules                      |
| ----------- | -------- | -------- | -------------------------- |
| `usernames` | string[] | yes      | min items 1, max items 500 |

### `friendRequestSchema`

Used by `POST /v1/friends/requests`.

| Field      | Type   | Required | Rules                       |
| ---------- | ------ | -------- | --------------------------- |
| `username` | string | yes      | min length 1, max length 39 |

### `leaderboardHideSchema`

Used by `PUT /v1/staff/users/:username/leaderboard-hidden`.

| Field        | Type    | Required | Rules                        |
| ------------ | ------- | -------- | ---------------------------- |
| `reason`     | string  | yes      | min length 1, max length 500 |
| `showReason` | boolean | no       | default false                |

### `leaderboardQuerySchema`

Used by `GET /v1/leaderboard`, `GET /v1/leaderboard/friends`.

| Field   | Type                       | Required | Rules          |
| ------- | -------------------------- | -------- | -------------- |
| `range` | "day" \| "week" \| "month" | no       | default "week" |

### `presenceInputSchema`

Used by `POST /v1/presence`.

| Field      | Type                                        | Required | Rules                       |
| ---------- | ------------------------------------------- | -------- | --------------------------- |
| `online`   | boolean                                     | yes      |                             |
| `language` | string                                      | no       | min length 1, max length 64 |
| `editor`   | "vscode" \| "jetbrains" \| "vim" \| "other" | no       |                             |

### `reviewDismissSchema`

Used by `POST /v1/staff/users/:username/review-dismiss`.

| Field  | Type   | Required | Rules          |
| ------ | ------ | -------- | -------------- |
| `note` | string | no       | max length 500 |

### `rowUpdateSchema`

Used by `PATCH /v1/me/row`.

| Field          | Type                                                         | Required | Rules       |
| -------------- | ------------------------------------------------------------ | -------- | ----------- |
| `style`        | "plain" \| "neon" \| "ember" \| "night" \| "pixel" \| "gold" | no       |             |
| `title`        | string, one of 17 values \| null                             | no       |             |
| `pinnedBadges` | string, one of 20 values[]                                   | no       | max items 3 |

### `sessionBatchSchema`

Used by `POST /v1/sessions`.

| Field                        | Type                                        | Required | Rules                                        |
| ---------------------------- | ------------------------------------------- | -------- | -------------------------------------------- |
| `sessions`                   | object[]                                    | yes      | min items 1, max items 500, see fields below |
| `sessions[].id`              | string                                      | yes      | format uuid                                  |
| `sessions[].startedAt`       | string                                      | yes      | format date-time                             |
| `sessions[].durationSeconds` | integer                                     | yes      | ≥ 1, ≤ 900                                   |
| `sessions[].language`        | string                                      | yes      | min length 1, max length 64                  |
| `sessions[].project`         | string                                      | no       | min length 1, max length 128                 |
| `sessions[].editor`          | "vscode" \| "jetbrains" \| "vim" \| "other" | yes      |                                              |
| `sessions[].linesAdded`      | integer                                     | no       | ≥ 0, ≤ 100000, default 0                     |
| `sessions[].linesRemoved`    | integer                                     | no       | ≥ 0, ≤ 100000, default 0                     |

### `settingsUpdateSchema`

Used by `PATCH /v1/me/settings`.

| Field              | Type           | Required | Rules |
| ------------------ | -------------- | -------- | ----- |
| `showPresence`     | boolean        | no       |       |
| `showLanguage`     | boolean        | no       |       |
| `showMomentBadges` | boolean        | no       |       |
| `profilePublic`    | boolean        | no       |       |
| `displayName`      | string \| null | no       |       |

### `staffAppointSchema`

Used by `PUT /v1/staff/members/:username`.

| Field  | Type                   | Required | Rules |
| ------ | ---------------------- | -------- | ----- |
| `role` | "moderator" \| "admin" | yes      |       |

### `staffUserQuerySchema`

Used by `GET /v1/staff/users/:username`.

| Field   | Type                    | Required | Rules                        |
| ------- | ----------------------- | -------- | ---------------------------- |
| `range` | "7d" \| "30d" \| "365d" | no       | default "7d"                 |
| `tz`    | string                  | no       | max length 64, default "UTC" |

### `staffUserSearchSchema`

Used by `GET /v1/staff/users`.

| Field   | Type    | Required | Rules                     |
| ------- | ------- | -------- | ------------------------- |
| `q`     | string  | no       | max length 39, default "" |
| `limit` | integer | no       | ≥ 1, ≤ 50, default 20     |

### `statsQuerySchema`

Used by `GET /v1/me/stats`.

| Field      | Type                    | Required | Rules                        |
| ---------- | ----------------------- | -------- | ---------------------------- |
| `range`    | "7d" \| "30d" \| "365d" | no       | default "7d"                 |
| `tz`       | string                  | no       | max length 64, default "UTC" |
| `project`  | string                  | no       | min length 1, max length 128 |
| `language` | string                  | no       | min length 1, max length 64  |
| `streak`   | string                  | no       |                              |

### `todayQuerySchema`

Used by `GET /v1/me/today`.

| Field | Type   | Required | Rules                        |
| ----- | ------ | -------- | ---------------------------- |
| `tz`  | string | no       | max length 64, default "UTC" |

### `welcomeSchema`

Used by `POST /v1/me/welcome`.

| Field       | Type                    | Required | Rules |
| ----------- | ----------------------- | -------- | ----- |
| `heardFrom` | string, one of 8 values | no       |       |

<!-- generated:api-requests end -->

## Versioning

- Additive changes (new optional fields, new endpoints) ship within `/v1`.
- Removing or changing a field, or tightening a limit, requires `/v2` or a deprecation period long
  enough for extensions to update. Extensions in the wild can't be upgraded instantly.
