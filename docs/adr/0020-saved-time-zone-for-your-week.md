# 0020: The saved time zone also draws your own week

**Status:** accepted · **Date:** 2026-12-18 · Builds on [ADR 0014](0014-badges.md) and
[ADR 0012](0012-public-profiles.md)

## Context

ADR 0014 saved the browser's time zone on the account (`users.time_zone`) and promised it's used
for the badges' local days, nights, mornings and weeks "and nothing else". ADR 0012 added one more
use, the days of the public streak, and recorded it, so each new use of the zone gets written down
where the promise is.

Your profile's first week (`/dashboard`) showed skeletons until the browser had fetched
`/v1/me/stats`, because days are bucketed in the viewer's time zone and the server rendering the
page didn't know it (#88). The account already holds that zone.

## Decision

- **The zone also draws your own first week.** `/v1/me` returns `timeZone` (the saved zone, or
  `null`), and the web server fetches the 7-day stats in it alongside the page's other requests,
  so the week arrives in the HTML.
- **The browser still decides.** If its zone differs from the saved one (you're travelling), or
  none is saved yet, the browser fetches the week in its own zone, as before. What you see is
  always in the zone you're in now.
- **Only you see it.** `timeZone` is returned only on your own `/v1/me`, which is
  `Cache-Control: private, no-store` like every route behind sign-in. It's never in a public
  response, a profile, the leaderboard or the staff lookup.
- **Nothing new is collected.** The zone is the one ADR 0014 already saves, from the same request.

## Consequences

- An additive field on `/v1/me` (`timeZone`, defaulting to `null` in the shared schema so clients
  accept servers that predate it), documented in `docs/api.md`.
- The privacy promises gain this use in the same change: `docs/extensions.md` → Privacy,
  `docs/data-model.md`, and the landing page's "Who sees what" row ("for badges, your streak and
  your week").
- Until now only your data export returned the zone. Returning it to its owner on `/v1/me` shows
  nothing they don't already know, but any later use, or showing it to anyone else, needs another
  ADR.
- The page's HTML now waits for the week's stats, in parallel with its other requests; the saving
  is one browser-to-API round trip after hydration (`docs/performance.md`, 2026-12-18).
