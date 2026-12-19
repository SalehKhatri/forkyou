# API reference

Base URL: `https://forkyou.dev/api` in production (through the web proxy), or the API host
directly (`http://localhost:4000` locally). Paths below are relative to the base.

The source of truth for every shape and limit is `packages/shared`. This page explains them.

## Authentication

| Method         | Used by                    | How                                                    |
| -------------- | -------------------------- | ------------------------------------------------------ |
| API key        | Editor extensions, scripts | `Authorization: Bearer fy_…`. Create keys in Settings. |
| Session cookie | The web app                | Set by the GitHub login flow. Browsers only.           |

Each endpoint accepts only the methods listed. An API key can't manage API keys, and a browser
cookie can't upload sessions.

## Caching

Every endpoint that needs an API key or a session cookie answers per user, so it sends
`Cache-Control: private, no-store`, refusals included: no shared cache (a CDN, a proxy) may store
one person's answer and serve it to someone else. The live event stream adds `no-transform`. Only
these answer the same for everyone, and may be cached:

| Endpoint                          | `Cache-Control`                                                                  |
| --------------------------------- | -------------------------------------------------------------------------------- |
| `GET /v1/leaderboard`             | `public, max-age=30`                                                             |
| `GET /v1/presence/online`         | `public, max-age=15`                                                             |
| `GET /v1/users/:username`         | `public, max-age=30`; a friend's view of a switched-off one: `private, no-store` |
| `GET /v1/users/:username/private` | `public, max-age=30`                                                             |

The rest send none: errors from the public endpoints, unknown routes, `GET /health`, the `/auth`
endpoints and the `410` answers to ForkYou 1.x extensions.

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

| Status | `code`                  | Meaning                                                  |
| ------ | ----------------------- | -------------------------------------------------------- |
| 400    | `invalid_request`       | Body or query failed validation. `message` says where.   |
| 400    | `confirmation_mismatch` | `DELETE /v1/me`: the typed username didn't match         |
| 400    | `cannot_friend_self`    | A friend request to yourself, or with your own link      |
| 400    | `cannot_block_self`     | Blocking yourself                                        |
| 401    | `unauthorized`          | Missing, unknown or revoked credentials                  |
| 403    | `forbidden`             | Staff endpoint, and your role doesn't allow it           |
| 403    | `outranked`             | Staff action on yourself or on equal or higher staff     |
| 404    | `not_found`             | Unknown route or resource (including another user's key) |
| 409    | `already_friends`       | A friend request to someone who's already your friend    |
| 409    | `blocked`               | A friend request to someone you've blocked               |
| 410    | `extension_outdated`    | A ForkYou 1.x endpoint. The client must update.          |
| 413    | `payload_too_large`     | Body too large (sessions: 512 KB)                        |
| 429    | `friend_request_limit`  | Today's friend requests are used up (see Limits)         |
| 429    | `too_many_streams`      | Too many live-event streams open for you (see Limits)    |
| 503    | `oauth_unconfigured`    | GitHub login isn't configured on this server             |
| 500    | `internal`              | Bug. Logged with a request id.                           |

## Limits

| Limit                           | Value                                                       |
| ------------------------------- | ----------------------------------------------------------- |
| Sessions per batch              | 500                                                         |
| Session length                  | 1 s – 15 min (extensions split longer stretches)            |
| Session age                     | ≤ 7 days old (older offline-queue entries are rejected)     |
| Clock skew tolerated            | 60 s                                                        |
| Lines added/removed per session | ≤ 100,000                                                   |
| Presence heartbeat              | every 60 s; online window 150 s                             |
| Friend requests sent            | 20 per UTC day (`FRIEND_REQUESTS_PER_DAY`)                  |
| Live-event streams              | 5 open per person per server (`MAX_EVENT_STREAMS_PER_USER`) |

## Endpoints

### `POST /v1/sessions` (API key)

Upload closed coding sessions.

```json
{
  "sessions": [
    {
      "id": "0b3f9b9e-6f43-4d6c-9a52-2f1d6f0c8a11",
      "startedAt": "2026-11-16T10:00:00.000Z",
      "durationSeconds": 420,
      "language": "typescript",
      "project": "forkyou",
      "editor": "vscode",
      "linesAdded": 12,
      "linesRemoved": 3
    }
  ]
}
```

`project`, `linesAdded` and `linesRemoved` are optional. `editor` is one of `vscode`, `jetbrains`,
`vim`, `other`.

Response `200`:

```json
{ "accepted": 1, "duplicates": 0, "rejected": [{ "id": "…", "reason": "overlaps_existing" }] }
```

| Rejection reason    | Meaning                                                          | Client action                |
| ------------------- | ---------------------------------------------------------------- | ---------------------------- |
| `future_start`      | Session ends after server time + skew                            | Drop; check the device clock |
| `too_old`           | Started more than 7 days ago                                     | Drop                         |
| `overlaps_in_batch` | Overlaps an earlier session in the same batch                    | Drop                         |
| `overlaps_existing` | Overlaps a session already stored (e.g. another editor was open) | Drop                         |

Once the sessions are stored, the API awards any badges they earned ([ADR 0026](adr/0026-badges-rows-and-time-zone.md)).
That never changes the response or fails the upload.

The whole batch is never rejected for one bad session (apart from schema errors, which are `400`).
**Clients must drop every id in `accepted`, `duplicates` and `rejected`** and retry only on network
errors or 5xx.

### `POST /v1/presence` (API key)

```json
{ "online": true, "language": "rust", "editor": "vscode" }
```

`204`. Send `online: true` every 60 s while the user is active and `online: false` on idle, sign-out
or exit. On blur, stop the heartbeat instead: `online: false` would hide the user whenever they
switch to the board.

### `GET /v1/presence/online` (public)

```json
{
  "count": 12,
  "users": [{ "username": "ada", "avatarUrl": null, "language": "rust", "lastSeenAt": "…" }]
}
```

Up to 100 users, most recent first. Respects each user's privacy settings. Cached 15 s.

### `GET /v1/leaderboard?range=day|week|month` (public)

Rolling 24 h / 7 d / 30 d windows. Top 100, ties broken by username. Cached 30 s. Accounts hidden
by the maintainer (ADR 0024) are left out.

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

`style`, `title` and `badges` are the row the user chose ([ADR 0026](adr/0026-badges-rows-and-time-zone.md)): an id
from `ROW_STYLES`, one from `TITLES` or `null`, and up to three pinned badges at the user's best tier.
They never change the ranking. Anything that comes from a moment badge is left out while the user
doesn't show those, so their row falls back to `plain`, no title and their other pins. These fields
were added after 2.0; treat missing values as `plain`, `null` and `[]`.

`previousRank` is where the person ranked on the same board at its comparison point
([ADR 0023](adr/0023-data-and-speed.md)): an hour ago for `day`, 24 hours ago for `week` and `month`
(`RANK_CHANGE_HOURS`). It's recomputed from the stored sessions, with the same rules, among everyone
visible, so it can be above 100 for someone who climbed onto the board. Keep its three meanings
apart:

| Value    | Meaning                                      | Show        |
| -------- | -------------------------------------------- | ----------- |
| a number | their rank at the comparison point           | the change  |
| `null`   | no time in that window, so new to the board  | "new"       |
| missing  | a server that predates the field, so unknown | no movement |

A late upload (editors may send sessions up to 7 days late) can change a `previousRank` after the
fact, since it reflects the sessions as stored now.

`hasProfile` says the person's row can link to `/u/<username>`
([ADR 0025](adr/0025-profiles-and-friends.md)). It's `true` for every row on the public board: the link
leads to a public profile or a switched-off profile's private page. Treat a missing value as
`false`: no link.

### `GET /v1/users/:username` (public)

Someone's public profile ([ADR 0025](adr/0025-profiles-and-friends.md)): only what's already public on
the board, plus their current streak. The name matches in any case. Cached 30 s
(`Cache-Control: public, max-age=30`).

A friend sees the profile even when it's switched off ([ADR 0025](adr/0025-profiles-and-friends.md)): with the
friend's session cookie, a switched-off profile answers `200` with the same shape and
`Cache-Control: private, no-store`. It's built outside the shared cache, so one friend's view never
reaches anyone else. Everyone else still gets the `404`, and an account hidden by staff stays `404`
to friends too.

```json
{
  "username": "ada",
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

- `boards`: each board they're in the top 100 of, exactly as `GET /v1/leaderboard` has them,
  `previousRank` included.
- `week`: the last 7 days, the same window as the week's board, whether they're on it or not.
- `codingNow`: `null` unless they're online and show their presence; `language` is `null` while
  they hide it.
- `streak`: consecutive days with any coding, counted in their own saved time zone (UTC until one is
  known), so it's the same for everyone who looks.
- `badges`: every badge they've earned, at its highest tier, in catalogue order. Moment badges
  only while they show them.
- `row`: their row as the board draws it (see `GET /v1/leaderboard`).

Never included: projects, days and hours, lines changed, editors, the name or email from GitHub,
or the time zone itself.

| Error                 | When                                                                                                                            |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| `404 not_found`       | No such account, the profile is switched off (unless you're their friend; its private page is below), or staff hid the account. |
| `400 invalid_request` | The name is longer than 39 characters (GitHub's limit)                                                                          |

### `GET /v1/users/:username/private` (public)

The page a switched-off profile shows everyone ([ADR 0025](adr/0025-profiles-and-friends.md)): who
they are, as the board already shows them, and nothing else. Ask for it after
`GET /v1/users/:username` answers `404`. The name matches in any case. Cached 30 s
(`Cache-Control: public, max-age=30`), and `X-Robots-Tag: noindex`.

```json
{ "username": "ada", "avatarUrl": "https://avatars.githubusercontent.com/u/1" }
```

`404 not_found` for no such account, a public profile (show `GET /v1/users/:username` instead) and
an account hidden by staff, all alike, so it never says someone was moderated. `400
invalid_request` for a name longer than 39 characters.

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
  "presenceLanguage": "typescript",
  "row": { "style": "ember", "title": "streak-keeper", "pinnedBadges": ["kindling", "polyglot"] },
  "timeZone": "Europe/Berlin",
  "createdAt": "…"
}
```

`leaderboardHidden` is `true` when staff have kept the account off the public leaderboard
([ADR 0024](adr/0024-moderation-and-staff.md)); stats and uploads are unaffected.
`leaderboardHiddenReason` is the reason if staff chose to show it, otherwise `null`. Both were added after the first 2.0
release, so clients should treat missing values as `false` and `null`.

`staffRole` is the signed-in user's own staff role, `"moderator"`, `"admin"` or `"super_admin"`,
or `null` ([ADR 0024](adr/0024-moderation-and-staff.md)). It's never returned for anyone else. Treat a
missing value as `null`.

`showMomentBadges` says whether others may see your moment badges (Night owl, Early bird, Weekend
warrior, Marathon). It's off by default ([ADR 0026](adr/0026-badges-rows-and-time-zone.md)). Treat a missing value as
`false`.

`presenceLanguage` is the language your editor last reported with `POST /v1/presence`, or `null`.
It's what "Coding right now" shows next to your name while `showLanguage` is on, and it's only
ever returned for you. Treat a missing value as `null`.

`row` is your row on the board as you chose it ([ADR 0026](adr/0026-badges-rows-and-time-zone.md)). Others may see
less of it (see `GET /v1/leaderboard`). Treat a missing value as the plain row.

`profilePublic` says your public profile is on ([ADR 0025](adr/0025-profiles-and-friends.md)). It's on
by default; off, your friends still get the full profile from `GET /v1/users/:username`, and
everyone else gets `404` there and your private page from `GET /v1/users/:username/private`.
Treat a missing value as `true`.

`timeZone` is the zone saved for your badges ([ADR 0026](adr/0026-badges-rows-and-time-zone.md)): the last `tz` a
`GET /v1/me/stats` request sent, or `null` until one has. It's only ever returned for you. The
profile uses it to draw your first week on the server ([ADR 0026](adr/0026-badges-rows-and-time-zone.md)). Treat a missing value as `null`.

### `PATCH /v1/me/row` (cookie)

Your row on the board: any of `style`, `title` (`null` removes it) and `pinnedBadges` (up to three
badge ids, each once; `[]` unpins all) → the updated user.

```json
{ "style": "ember", "title": "streak-keeper", "pinnedBadges": ["kindling", "polyglot"] }
```

Every choice must be unlocked by a badge you've earned (`ROW_STYLES` and `TITLES` in
`packages/shared`). Either the whole patch is saved or none of it:

| Error                      | When                                                                                           |
| -------------------------- | ---------------------------------------------------------------------------------------------- |
| `400 locked`               | You haven't earned what unlocks it: "Earn Top 10 to use the Gold style"                        |
| `400 moment_badges_hidden` | It comes from a moment badge, "Show my moment badges" is off, and it isn't already on your row |
| `400 invalid_request`      | An unknown id, more than three pins, or the same badge twice                                   |

### `PATCH /v1/me/settings` (cookie)

`{ "showPresence"?: boolean, "showLanguage"?: boolean, "showMomentBadges"?: boolean,
"profilePublic"?: boolean }` → the updated user. Changes show on the board and on profiles at
once.

### `GET /v1/me/today?tz=<IANA zone>` (API key or cookie)

Seconds coded today, a calendar day in `tz` (default `UTC`; unknown zones are a `400`). It counts
the same sessions as the last entry of `days` in `/v1/me/stats`, but it's one cheap query. Editors
show it in the status bar and ask after every upload, so use this rather than the full stats.

```json
{ "day": "2026-11-20", "seconds": 5400 }
```

### `GET /v1/me/stats?range=7d|30d|365d&tz=<IANA zone>[&project=…][&language=…][&streak=false]` (API key or cookie)

`tz` defaults to `UTC`; unknown zones are a `400`. A `tz` the request sends is also saved on the
account as your time zone for badges ([ADR 0026](adr/0026-badges-rows-and-time-zone.md)); the `UTC` default isn't.
Everything covers the same calendar days in `tz`:
today and the 6, 29 or 364 days before it. A session counts toward the day it started. `days` is
dense (one entry per day, oldest first, zero-filled). Languages and projects return the top 20.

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

- `heatmap`: seconds per local weekday and hour, 7 rows (Monday first) of 24. A session is split
  across the hours it spans, so 10:55–11:10 adds 300 to 10:00 and 600 to 11:00. Values are rounded
  to the second, so the cells can differ from `totalSeconds` by a few seconds. (The example shows
  one row.)
- `streak`: consecutive local days with any coding, over **all time**, not just `range`. Today
  isn't over yet, so a streak that reached yesterday is still `current`.
- `highlights`: `activeDays` are days in the range with any coding. `dailyAverageSeconds` averages
  over those days, not every day in the range. `bestDay` is the day with the most time (the
  earliest on a tie), or `null` if there was none.
- `editors`: every editor, most time first. `lines`: lines added and removed in the range.

**Filters.** `project=<name>` and `language=<id>` narrow every figure, the streak included, to
sessions with exactly that project or language. Both can be combined, for example
`/v1/me/stats?range=30d&project=forkyou&language=rust`. Sessions only have a project when the
editor sends one (`forkyou.sendProjectName`). An empty value is a `400`; a name with no sessions
returns empty figures. Servers from before the filters ignore them and return unfiltered figures.

These five fields were added after 2.0. `packages/shared` gives them empty defaults, so clients
also accept responses from older servers.

**Skipping the streak.** `streak=false` leaves `streak` out of the answer. It's the one figure that
reads your whole history, and it's the same for every `range`, so a client that already has it skips
it: the profile switching tabs, the share dialog's year. Absent or `true`, it's included; a value
that isn't a yes or a no (`streak=maybe`) is a `400`. Servers from before the parameter ignore it
and include the streak. Don't parse a `streak=false` answer with `statsResponseSchema`: its default
would fill in a streak of 0. Its type is `StatsWithoutStreak`.

### `GET /v1/me/badges` (API key or cookie)

Your badges ([ADR 0026](adr/0026-badges-rows-and-time-zone.md)): every tier you've earned, oldest first, and how far
you are with each of the twenty badges in `BADGES` (`packages/shared/src/badges.ts`).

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

- `seen` is `false` until the web has celebrated the tier (`POST /v1/me/badges/seen`).
- `value` is in the badge's `unit`: days in a row, hours, nights, weeks in the top 10, and so on,
  rounded down to one decimal. `next` is the threshold of the next tier, or `null` once every tier
  is earned. Anniversary's `value` is this year's active days, and its `next` is always `100`.
- Rank progress counts finished UTC calendar weeks, and is at most an hour old.

### `POST /v1/me/badges/seen` (cookie)

`{ "tiers": [{ "badge": "night-owl", "tier": 2 }] }` (1 to 100 tiers) → `204`. Marks those tiers
as celebrated, so the web shows each one once. A tier that was already seen keeps its time. An id
that isn't in `BADGES` is a `400`.

### `DELETE /v1/me` (cookie)

Deletes the account and everything stored for it: coding sessions, the daily rollup, badges, API
keys and browser logins. The body must repeat the username exactly, so an account is never deleted by
accident:

```json
{ "confirm": "ada" }
```

`204` and the session cookie is cleared. `400 confirmation_mismatch` if `confirm` isn't the
username. API keys can't delete accounts (`401`).

### `GET /v1/me/export` (cookie)

Everything ForkYou stores about you, as a JSON file download
(`Content-Disposition: attachment; filename="forkyou-<username>-<date>.json"`):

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

`user` is the `/v1/me` response plus `githubId`, the rest of the latest presence and the time zone
saved for badges and the public streak (`null` until a stats request sent one), and
`friendLinkCreatedAt`, when you made your friend link (`null` without one; treat a missing value as
`null`). `badges` lists every
tier you've earned, oldest first. `leaderboardHiddenReason` is always filled in when the account is hidden, even if it isn't
shown on the dashboard (ADR 0024). `friends` lists your friends and the requests on either side
(`friends`, `incoming`, `outgoing`) with when, and `blocked` the people you've blocked
([ADR 0025](adr/0025-profiles-and-friends.md)). Both were added later, so treat a missing value as `[]`. Your
friend link's token isn't included: only its hash is kept. Never included: API key and login token hashes. Shape:
`accountExportSchema` in `packages/shared`.

### Friends (cookie)

Friendships are mutual: one person asks, the other accepts ([ADR 0025](adr/0025-profiles-and-friends.md)).
Editors have no business here, so API keys get `401`. Usernames match in any case.

| Endpoint                                     | Body / response                                                                                                                                                                                                                                                       |
| -------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /v1/friends/status/:username`           | `{ status }`: `none`, `outgoing`, `incoming`, `friends`, `blocked` (you blocked them) or `self`, for a profile's "Add friend" button. `none` for an unknown name and for someone who blocked you.                                                                     |
| `GET /v1/friends`                            | `{ friends, incoming, outgoing, blocked, link }`. The lists are `[{ username, avatarUrl, since }]`, newest first; `since` is when you became friends, the request was sent, or you blocked them. `link` is `{ createdAt }` while your friend link is on, else `null`. |
| `POST /v1/friends/requests`                  | `{ username }` or `{ token }` (from a friend link) → `201 { "status": "pending" }`, or `200 { "status": "friends" }` if they had already asked you, which accepts theirs.                                                                                             |
| `POST /v1/friends/requests/:username/accept` | `204`, or `404` if they haven't asked you                                                                                                                                                                                                                             |
| `DELETE /v1/friends/requests/:username`      | Declines their request or cancels yours: `204`, or `404` if no request waits between you. Nobody is told.                                                                                                                                                             |
| `DELETE /v1/friends/:username`               | Ends the friendship, from either side: `204`, or `404` if you aren't friends. Nobody is told.                                                                                                                                                                         |
| `POST /v1/me/friend-link`                    | Makes your friend link, replacing the old one, which stops working: `201 { "token": "…" }`. **Shown once**; only its SHA-256 is stored.                                                                                                                               |
| `DELETE /v1/me/friend-link`                  | Turns your friend link off: `204`, also when there's none                                                                                                                                                                                                             |
| `POST /v1/friends/links/resolve`             | `{ token }` → `{ username, avatarUrl, status }`: whose link it is, with `status` `none`, `outgoing`, `incoming`, `friends`, `self` or `blocked` (you blocked them). `404` for an unknown link.                                                                        |
| `POST /v1/friends/blocks`                    | `{ username }` → `200 { "blocked": true }` once they're blocked: any friendship or request between you ends and they can't ask again. They aren't told. `false` when nothing was stored (see below).                                                                  |
| `DELETE /v1/friends/blocks/:username`        | Unblocks: `204`. Nothing comes back; you'd both have to ask again.                                                                                                                                                                                                    |

Asking again while your request waits changes nothing and isn't counted. A request is refused with
`404` for an unknown account, `400 cannot_friend_self`, `409 already_friends`, and
`429 friend_request_limit` once you've sent 20 that UTC day; cancelled requests still count, and
accepting someone by asking them back doesn't. It's also refused with `409 blocked` when you've
blocked them: unblock them first.

**Friend links** are how someone you don't share a board with finds you. The web shows a link as
`/f/<token>`; the token travels to the API only in request bodies. A request with a link's
`token` reaches its owner even when their profile is off or hidden, since sharing the link is
their consent, and it counts against the daily limit like a request by name. `400
cannot_friend_self` for your own link.

**Blocks** answer like nothing is there. A blocked person asking you, by name or by link, gets the
same `404` as an unknown name or link, and resolving your link answers `404` too. Your own block is
always checked first, so someone blocking you back never changes what you see. A block is stored
only on someone you can already see: a public profile or a switched-off one's private page, anyone
with a request or friendship with you, or someone you've blocked already. For an unknown name, or
an account hidden by staff with nothing between you, blocking stores nothing and answers
`{ "blocked": false }`, the same for both, so neither the answer nor your blocked list can be used
to find hidden accounts. Block from a request or a
friend's row, while something is between you, and it always takes.
`400 cannot_block_self` for yourself.

These endpoints never say whether a username exists that staff have hidden: such an account
answers a request or block by name with the same `404` (or `{ "blocked": false }`) as an unknown
one, as its profile does ([ADR 0024](adr/0024-moderation-and-staff.md)), unless they've already
asked you: then asking back accepts as usual. They can still send requests, and be reached through
a friend link. An account whose public profile is off is reached by name like any other, since its
private page shows it's there ([ADR 0025](adr/0025-profiles-and-friends.md)). Accept, decline and
remove answer the same `404` for an unknown name as for someone with nothing between you. A friend whom staff later hide stays in your list:
moderation keeps them off boards, not out of friends.

### `GET /v1/leaderboard/friends?range=day|week|month` (cookie)

Your friends board ([ADR 0025](adr/0025-profiles-and-friends.md)): you and your friends, ranked by the public
board's rules, so a friend's time is the same number on both. Same shape as `GET /v1/leaderboard`,
with three differences:

- **No top-100 cut:** everyone among you with time in the window is on it, however far down the
  public board. There's no cap on friends, so neither is there on the entries.
- **Hidden accounts are left out,** except you: your own friends board always shows you.
- **No `previousRank` yet.** Clients read a missing value as unknown and show no movement.

`hasProfile` is `true` for every friend, since friends see each other's profiles even when they're
switched off, and for your own row unless staff have hidden you (then your profile answers `404`). Per user, so it's never cached
(`Cache-Control: private, no-store`). `401` without a session; API keys can't read it.

### Live friend notifications (cookie)

Friend requests and acceptances arrive within a second while the site is open
([ADR 0025](adr/0025-profiles-and-friends.md)), as [Server-Sent Events](https://html.spec.whatwg.org/multipage/server-sent-events.html):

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

- `ready` comes first, once the stream is subscribed. `friend_request` means someone asked you;
  `friend_accepted` means someone accepted your request, by accepting or by asking you back. The
  data is only who, as their profile shows them: `username` and `avatarUrl` (`friendEventDataSchema`
  in `packages/shared`). `avatarUrl` was added later; treat a missing one as `null`.
- A comment every 25 s keeps proxies from closing an idle stream. The session is checked once,
  when it opens, and the server ends the stream after an hour, so a signed-out tab doesn't keep
  getting events: the browser's `EventSource` reconnects by itself and signs in again. Sent
  `Cache-Control: private, no-store, no-transform` and `X-Accel-Buffering: no`, so proxies pass
  each event on at once: one that compressed the stream (the web app's `/api` rewrite would) holds
  every event until the stream ends.
- Open it only while the page is visible. Catch up with `GET /v1/friends/notifications` below on
  every `ready` and whenever the tab comes back: an event sent while no stream was open (or while
  the server was reconnecting to Postgres) isn't kept.
- `429 too_many_streams` past `MAX_EVENT_STREAMS_PER_USER` open at once; `401` without a session.

| Endpoint                              | Body / response                                                                                                                                                                                 |
| ------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /v1/friends/notifications`       | `{ incoming, accepted }`: how many requests wait for you, and `[{ username, avatarUrl }]` who accepted yours since you last saw it, oldest first; at most 500, so mark them seen and ask again. |
| `POST /v1/friends/notifications/seen` | `{ usernames }`, the acceptances you showed → `204`. Only those are marked seen, so one that arrived after you looked is still listed next time. `400` for anything but 1–500 usernames.        |

### API keys (cookie)

| Endpoint              | Body / response                                                                                    |
| --------------------- | -------------------------------------------------------------------------------------------------- |
| `GET /v1/keys`        | `[{ id, name, prefix, lastUsedAt, createdAt }]`, active keys only                                  |
| `POST /v1/keys`       | `{ name }` → `201 { id, name, prefix, lastUsedAt, createdAt, key }`. **`key` is shown only once.** |
| `DELETE /v1/keys/:id` | `204`, or `404` if it isn't yours or is already revoked                                            |

### Auth (browser)

| Endpoint                    |                                                                                                                                                                                                                                                                                                        |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `GET /auth/github?next=`    | Starts the OAuth flow (redirect). `next` is where to come back to: only a friend link (`/f/<token>`), a profile (`/u/<username>`) or the friends board (`/leaderboard?range=<window>&board=friends`), matched by `signInReturnSchema`; anything else is ignored, so it can't send you to another site. |
| `GET /auth/github/callback` | OAuth callback → sets the session cookie → redirects to `next` if one was given, else `/dashboard` (or `/login?error=…`)                                                                                                                                                                               |
| `POST /auth/logout`         | `204`. Deletes the session and clears the cookie.                                                                                                                                                                                                                                                      |

### Staff (cookie, staff only)

Staff tools ([ADR 0024](adr/0024-moderation-and-staff.md)). They take a browser session only: an API key
gets `401`, even a super admin's. Someone without the right role gets `403 forbidden`, and staff
can't act on their own account or on staff ranked at or above them (`403 outranked`).

`:username` ignores case everywhere here, as GitHub does: `/v1/staff/users/Rook` finds `rook`.
Responses always use the stored spelling.

| Endpoint                                              | Role        | Body / response                                                                                                                                                                                                                     |
| ----------------------------------------------------- | ----------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /v1/staff/members`                               | moderator   | `[{ username, avatarUrl, role }]`, most trusted first: the staff ranked at or below you ([ADR 0024](adr/0024-moderation-and-staff.md)), so admins see admins and moderators and super admins see everyone                           |
| `PUT /v1/staff/members/:username`                     | super admin | `{ "role": "moderator" \| "admin" }` → `{ username, avatarUrl, role }`. `404` if they've never signed in.                                                                                                                           |
| `DELETE /v1/staff/members/:username`                  | super admin | `204`, or `404` if they aren't staff                                                                                                                                                                                                |
| `GET /v1/staff/leaderboard-hidden`                    | moderator   | `[{ username, hiddenAt, reason, reasonVisible }]`, oldest first                                                                                                                                                                     |
| `PUT /v1/staff/users/:username/leaderboard-hidden`    | moderator   | `{ "reason": "…", "showReason"?: false }` → `204`. Hiding again replaces the reason.                                                                                                                                                |
| `DELETE /v1/staff/users/:username/leaderboard-hidden` | moderator   | `204`, or `404` if the account isn't hidden                                                                                                                                                                                         |
| `GET /v1/staff/overview`                              | moderator   | `{ generatedAt, users: { total, staff, hiddenFromLeaderboard }, activeUsers: { today, week, month }, onlineNow, days: [{ day, signups, activeUsers, seconds }], languages, editors }`. Cached for a minute.                         |
| `GET /v1/staff/review-queue`                          | moderator   | `[{ username, avatarUrl, weekSeconds, flags }]`, most time this week first. Cached for a minute.                                                                                                                                    |
| `POST /v1/staff/users/:username/review-dismiss`       | moderator   | `{ "note"?: "…" }` → `204`. Takes the account's current flags out of the queue.                                                                                                                                                     |
| `GET /v1/staff/users?q=<text>&limit=20`               | moderator   | `[{ username, avatarUrl, staffRole, hidden, lastSeenAt }]`. Ignores case; names starting with `q` first, then names containing it, each most recently seen first. Without `q`, the most recently seen accounts. `limit` is 1 to 50. |
| `GET /v1/staff/users/:username?range=7d&tz=<zone>`    | moderator   | The account for review: profile, `staffRole`, `leaderboard` (hidden, reason, visibility), `apiKeys` (active count, last use), `recent` seconds (24 h / 7 d / 30 d) and `stats` as in `/v1/me/stats`, but `projects` is always `[]`  |
| `POST /v1/staff/users/:username/revoke-keys`          | admin       | `{ "revoked": 2 }`. Revokes every active key; `0` changes and records nothing.                                                                                                                                                      |
| `GET /v1/staff/audit?limit=50&before=<cursor>`        | admin       | `{ entries: [{ id, action, actor, target, details, createdAt }], next }`, newest first                                                                                                                                              |

"Role" is the least trusted role allowed; more trusted roles can too. Super admins are set with
`SUPER_ADMIN_GITHUB_IDS` and can't be appointed or removed through the API.

The overview uses UTC days (it reads the `daily_stats` rollup): `days` is the last 30, zero-filled;
`languages` is the top 10 over 30 days; `editors` covers the last 7 days. `onlineNow` only counts
people who allow being shown online.

**Review queue.** Accounts with a pattern worth a human look over the last 7 days. Nothing happens
to a flagged account; staff decide. Accounts already hidden from the leaderboard are left out. The
thresholds are `REVIEW` in `apps/api/src/services/review.ts`.

| `kind`        | Flagged when                                                                                        | Fields                               |
| ------------- | --------------------------------------------------------------------------------------------------- | ------------------------------------ |
| `no_breaks`   | 8 hours or more with no gap between sessions longer than 10 minutes                                 | `from`, `to`, `seconds` (the span)   |
| `sudden_jump` | 20 hours or more in the last 7 UTC days, and at least 5× their average week over the 3 weeks before | `weekSeconds`, `baselineWeekSeconds` |

Dismissing records `review.dismiss` and hides the flags whose evidence began before it. A new
unbroken stretch after the review brings the account back; a jump comes back only if it's still
there once the 7-day window starts after the review. Hiding an account also takes it off the queue.

Lookup never returns project names (they're private to their owner), API keys or token hashes.
Any staff member can look up any account, since looking isn't acting. Revoked keys stop working
immediately; the user creates a new one in Settings.

Hiding and showing take effect on the public leaderboard immediately. The rules are the same as the
CLI's ([ADR 0024](adr/0024-moderation-and-staff.md)).

Every write is recorded in the audit log. `actor` and `target` are usernames, or `null` once that
account has been deleted. `limit` is 1–200 (default 50). To read older entries, pass `next` back as
`before`; it's `null` on the last page. A `before` value the API didn't produce is a `400`.

### `GET /health`

`200 {"status":"ok"}`, or `503` if the database is unreachable.

## Versioning

- Additive changes (new optional fields, new endpoints) ship within `/v1`.
- Removing or changing a field, or tightening a limit, requires `/v2` or a deprecation period long
  enough for extensions to update. Extensions in the wild can't be upgraded instantly.
