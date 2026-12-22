# 0026: Badges, row styles and the saved time zone

**Status:** accepted · **Date:** 2026-12-19 · **Area:** badges · Merges ADR 0014, ADR 0015 and ADR 0020

## Context

Badges give people something to reach for beyond the leaderboard: a streak to keep, hours to
build up, a habit to show, a week to win. They feed row styles, public profiles
([ADR 0025](0027-profiles-and-friends.md)) and share cards ([ADR 0010](0010-share-cards.md)). So
they are data, not decoration: they need agreed rules, storage, and a clear answer to who sees
them, because some describe habits. Some rules depend on the local time of day or calendar, while
the server stores only UTC instants. People show badges on their leaderboard row, which must never
change the ranking or need moderation.

## Decisions

1. **One badge catalogue, in `packages/shared/src/badges.ts`, is the source of truth.** Five
   families: streaks, hours, rank, moments and milestones. Most badges have tiers, each harder than
   the last; Anniversary earns one tier a year. Ids are never renamed: they're stored in
   `user_badges` and name the artwork (`badge-<id>.svg`, listed in `docs/brand.md`).
2. **Rules count local days and counted time only.** Days are local calendar days. Calendar weeks
   run Monday to Sunday: local for Perfect week and Weekend warrior, UTC for Polyglot and the rank
   badges (from the UTC rollup). Streak badges use your longest streak. Idle time never counts
   (`docs/tracking.md`); Marathon overrides no anti-inflation rule or staff review.
3. **Earned badges are stored and never taken away.** `user_badges` holds one row per earned tier
   (`user_id`, `badge`, `tier`, `earned_at`, `seen_at`). Rows are only added; a rule change
   removes nothing, account deletion does. `seen_at` lets the web celebrate a new tier once.
4. **Badges are awarded where the data changes, idempotently.** After each upload commits, the
   API checks the rules that upload could move; it never fails the upload. Rank badges come from
   the hourly rank refresh, which ranks every finished UTC week from `daily_stats`, with hidden
   accounts left out ([ADR 0024](0024-moderation-and-staff.md)). `db:award-badges` backfills
   anyone from their history and is safe to rerun.
5. **Your time zone is saved, and local rules use it.** The API keeps the IANA zone from your
   latest `/v1/me/stats?tz=` request (`users.time_zone`, null until then; rules use UTC until it's
   known). It's used for the badges' local days, nights, mornings and weeks, the public profile
   streak's days ([ADR 0025](0027-profiles-and-friends.md)) and drawing your own first week.
6. **Only you see your time zone.** Your own `/v1/me` (`timeZone`, `private, no-store`) and your
   data export return it. Never a profile, the leaderboard, the staff lookup or any public
   response. Any new use, or showing it to anyone else, needs a new ADR and the privacy docs first.
7. **The browser decides which zone draws your week.** The web server fetches your first week in
   the saved zone so it arrives in the HTML. If the browser's zone differs (you're travelling) or
   none is saved, the browser fetches the week in its own zone. You always see the zone you're in.
8. **Who sees which badges.** You see every tier and your progress on the rest. Everyone sees your
   streak, hours, rank and milestone badges: on your profile while it's public, and the ones you pin
   on your board row, which shows its style, title and pins even with your profile off. Staff see
   what everyone sees. Hidden accounts keep their badges, but none show while hidden.
9. **Moment badges are private unless you show them.** Night owl, Early bird, Weekend warrior and
   Marathon say when and how long you code. "Show my moment badges" is off by default; while it's
   off, only you see them, and a style, title or pin from one shows nowhere.
10. **Your row carries presets only, each unlocked by a badge.** A row style, a title and up to
    three pinned badges, defined in `packages/shared/src/row-styles.ts`. Nothing is typed, so
    nothing needs moderation. Ids are stored on `users`: never rename one. A new style or title is
    a catalogue change, not an ADR, as long as a badge unlocks it.
11. **Saving checks every choice against your badges.** `PATCH /v1/me/row` saves `row_style`
    (default `plain`), `title` (null) and `pinned_badges` (up to three ids), all or nothing. A
    choice you haven't earned is `400 locked`. Badges are never taken away, so a saved choice stays
    valid. A pin is a badge id and always shows your highest tier.
12. **Moment choices survive hiding.** Newly choosing a style, title or pin from a moment badge
    while they're hidden is `400 moment_badges_hidden`; one already on your row can be saved again,
    so editing the rest keeps it. Hidden, your public row drops it (Plain, no title, no moment
    pins) without forgetting it, and it comes back when you show moment badges again.
13. **The board shows rows without changing ranks.** Each `GET /v1/leaderboard` entry has `style`,
    `title` and `badges` (`[{ badge, tier }]`), additive with defaults (`plain`, `null`, `[]`). The
    pins' tiers come from one query inside the cached refresh. Same query, same order.
14. **You customise your row from your profile.** "Your row on the board" shows it as others do;
    "Customise your row" opens a Radix dialog with earned and locked choices and a live preview.
    The API and the preview share `publicRow()`, so both show the same row.

## Why

- **A wide, tiered set holds people longer** than a few badges most earn in week one.
- **One catalogue** means the API awards, checks and the web shows exactly the same thing.
- **Never taking badges away** keeps saved rows valid and is fair to people after rule changes.
- **Awarding at upload time** keeps badges fresh. The cost is work on the busiest endpoint, kept
  small by reading the rollup and only the rules an upload can move (measured in
  `docs/performance.md`). Rank badges need no snapshot table: every week is recomputed and tiers
  are inserted if missing ([ADR 0023](0023-data-and-speed.md)).
- **The saved zone is the one most people mean by "your local time".** Travel shifts it; we accept
  that rules use the zone known at the time. Saving it is new stored data, so
  `docs/extensions.md` → Privacy, `docs/data-model.md` and the landing page's "Who sees what" list
  each use. Returning it to its owner shows them nothing new.
- **Server-drawn weeks** save a browser-to-API round trip after hydration; the HTML waits for the
  week's stats, in parallel with the page's other requests.
- **Presets avoid moderation**, and keeping moment badges opt-in keeps habits private: a Night row
  or "Night owl" title would otherwise give them away.
- **Additive fields** keep shipped extensions and older clients working; the extension itself
  doesn't change.
