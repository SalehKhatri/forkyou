# 0012: Public profiles

**Status:** accepted, partly superseded by [ADR 0019](0019-private-profiles.md) ·
**Date:** 2026-12-17 (proposed 2026-12-04) · Builds on
[ADR 0014](0014-badges.md) and [ADR 0015](0015-row-styles.md)

## Context

Today a person on ForkYou is a row on the leaderboard and nothing more: a username, an avatar, a
time and a top language. Friends (#41) need somewhere to land when you look someone up or accept
an invite, and the board's rows read as if they lead somewhere. A public profile page answers
both.

It also changes what's public, which the landing page's "Who sees what" table and
`docs/extensions.md` → Privacy promise in public. Those promises say everyone sees your username,
avatar, and time and top language this week, and, since badges and row styles shipped (ADR 0014,
ADR 0015), your milestone badges and your row on the board; everything about individual days and
hours, lines changed and projects is yours (and staff's, for review) only. A profile must not
quietly widen that.

This ADR was proposed before badges, row styles and rank movement (ADR 0016) were built. Those
ADRs already decided what a profile shows of them, and this version, accepted after them, says so
instead of leaving it for later.

## Decision

- **A page per person at `/u/<username>`, from a public endpoint.** `GET /v1/users/:username`
  needs no sign-in and is cached briefly like the leaderboard. Board rows link to it, and so will
  friends.
- **It shows only what's already public, plus one figure.**
  - Username and avatar.
  - Rank and time on each board (24 hours, 7 days, 30 days) where they're in the top 100, with
    the rank's movement as the board shows it (ADR 0016), and this week's time and top language
    either way. Ranks come from the boards themselves, so a profile never disagrees with them.
  - "Coding now" and its language, only when their presence and language settings allow it.
  - **The current streak, as a number of days.** This is the one addition. It says how many days
    in a row, not which days or how long, and streak badges already make its milestones public
    (Bonfire is a 30-day streak). Days are counted in the owner's saved time zone, the same local
    days their streak badges count (ADR 0014), or UTC until it's known, so the number doesn't
    change with whoever is looking.
  - Their badges, as ADR 0014 decided: every milestone badge at its highest tier, and moment
    badges only while "Show my moment badges" is on.
  - Their row on the board, as ADR 0015 decided: style, title and pinned badges, drawn the way the
    board draws it.
- **It never shows** projects, the day-by-day chart, the hourly heatmap, lines changed, editors,
  their name or email from GitHub, or anything about API keys. Those stay "Only you", as promised.
- **You can turn it off.** A "Public profile" switch in Settings → Privacy, on by default because
  everything on it is already public on the board. Off means `/u/<username>` answers 404, and your
  board row isn't a link: leaderboard entries say whether a profile exists, so the board links only
  rows that lead somewhere. You stay on the board: hiding from the board is a moderation action
  (ADR 0007), not a privacy setting.
- **Hidden and unknown look the same.** A profile of an account hidden by staff (ADR 0007), or one
  with the switch off, answers exactly like a username that doesn't exist: `404 not_found`. It
  never hints that someone was moderated.
- **Profiles aren't indexed.** Pages carry `noindex`, so searching someone's name doesn't turn up
  their coding hours. Sharing a link still works.

## Consequences

- New API surface, all additive: `GET /v1/users/:username`, its schema in `packages/shared`, a
  `profile_public` column on `users` (default true), the switch in the settings endpoint, and an
  optional field on leaderboard entries saying whether the profile is public. It ships with
  `docs/api.md` and `docs/data-model.md`, and with tests for 404 on hidden, opted-out and unknown
  users, and that none of the "never" list is ever in the response.
- The streak becomes public. The "Who sees what" table on the landing page, `docs/extensions.md`
  → Privacy, and the data export description gain a line for it, in the same change. The saved
  time zone, promised today for badges only, gains one more use (the public streak's days), and
  those promises say so; the zone itself is never shown.
- Usernames are matched without regard to case, as staff search already does. Responses are cached
  briefly with a bound on how many are kept, so requests for many made-up usernames can't grow the
  API's memory.
- The board's rows become links once this ships, and #41 (friends) builds on the page.
- One more cached public read. It's per user and small, so it doesn't need the leaderboard's
  rollup; measure it with the load-test data before launch (`docs/performance.md`).
- Usernames come from GitHub and can change. A renamed account's old `/u/` URL stops working; we
  don't keep redirects.
