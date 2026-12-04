# 0012: Public profiles

**Status:** proposed · **Date:** 2026-12-04

## Context

Today a person on ForkYou is a row on the leaderboard and nothing more: a username, an avatar, a
time and a top language. Friends (#41) need somewhere to land when you look someone up or accept
an invite, and the board's rows read as if they lead somewhere. A public profile page answers
both.

It also changes what's public, which the landing page's "Who sees what" table and
`docs/extensions.md` → Privacy promise in public. Those promises say everyone sees your username,
avatar, and time and top language this week; everything about individual days and hours, lines
changed and projects is yours (and staff's, for review) only. A profile must not quietly widen
that.

## Decision

- **A page per person at `/u/<username>`, from a public endpoint.** `GET /v1/users/:username`
  needs no sign-in and is cached briefly like the leaderboard. Board rows link to it, and so will
  friends.
- **It shows only what's already public, plus one figure.**
  - Username and avatar.
  - Rank and time on each board (24 hours, 7 days, 30 days) where they're in the top 100, and this
    week's time and top language either way.
  - "Coding now" and its language, only when their presence and language settings allow it.
  - **The current streak, as a number of days.** This is the one addition. It says how many days
    in a row, not which days or how long, and badges (#39) will make streak milestones public
    anyway (Bonfire is a 30-day streak).
  - Later, the badges, title and row style they've earned (#39, #40).
- **It never shows** projects, the day-by-day chart, the hourly heatmap, lines changed, editors,
  their name or email from GitHub, or anything about API keys. Those stay "Only you", as promised.
- **You can turn it off.** A "Public profile" switch in Settings → Privacy, on by default because
  everything on it is already public on the board. Off means `/u/<username>` answers 404, and your
  board row isn't a link. You stay on the board: hiding from the board is a moderation action
  (ADR 0007), not a privacy setting.
- **Hidden and unknown look the same.** A profile of an account hidden by staff (ADR 0007), or one
  with the switch off, answers exactly like a username that doesn't exist: `404 not_found`. It
  never hints that someone was moderated.
- **Profiles aren't indexed.** Pages carry `noindex`, so searching someone's name doesn't turn up
  their coding hours. Sharing a link still works.

## Consequences

- New API surface, all additive: `GET /v1/users/:username`, its schema in `packages/shared`, a
  `profile_public` column on `users` (default true), and the switch in the settings endpoint. It
  ships with `docs/api.md` and `docs/data-model.md`, and with tests for 404 on hidden, opted-out and
  unknown users.
- The streak becomes public. The "Who sees what" table on the landing page, `docs/extensions.md`
  → Privacy, and the data export description gain a line for it, in the same change.
- The board's rows become links once this ships, and #41 (friends) builds on the page.
- One more cached public read. It's per user and small, so it doesn't need the leaderboard's
  rollup; measure it with the load-test data before launch (`docs/performance.md`).
- Usernames come from GitHub and can change. A renamed account's old `/u/` URL stops working; we
  don't keep redirects.
