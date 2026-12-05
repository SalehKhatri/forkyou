# 0014: Badges

**Status:** accepted · **Date:** 2026-12-05

## Context

Badges give people something to reach for beyond the leaderboard: a streak to keep, hours to
build up, a moment to have (#39). They also feed row styles and pinned badges (#40), public
profiles (ADR 0012) and the share cards (ADR 0010). That makes them data, not decoration: they need
rules everyone agrees on, somewhere to be stored, and a clear answer to who sees them, because some
of them describe habits.

Two of them, Night owl and Early bird, depend on the time of day, and the server only stores UTC
instants. The browser already sends its time zone with every stats request (`/v1/me/stats?tz=`),
but nothing keeps it.

## Decision

**Fourteen badges in three families,** defined once in `packages/shared` (id, family, name, rule,
threshold) so the API and the web agree:

| Family  | Badge         | Earned when                                                        |
| ------- | ------------- | ------------------------------------------------------------------ |
| Streak  | Spark         | your longest streak reaches 3 days                                 |
|         | Kindling      | … 7 days                                                           |
|         | Bonfire       | … 30 days                                                          |
|         | Centurion     | … 100 days                                                         |
|         | Eternal       | … 365 days                                                         |
| Hours   | Seedling      | 1 hour coded, all time                                             |
|         | Branching out | 10 hours                                                           |
|         | Deep roots    | 100 hours                                                          |
|         | Evergreen     | 1,000 hours                                                        |
| Moments | Night owl     | 30 minutes or more coded between 23:00 and 04:00 in your time zone |
|         | Early bird    | 30 minutes or more coded between 05:00 and 07:00 in your time zone |
|         | Polyglot      | 30 minutes or more in each of 5 languages within the last 7 days   |
|         | Top 10        | in the 7-day leaderboard's top 10 when it refreshes                |

Streaks are local calendar days, as on the profile, and use the longest streak, so a badge earned
on a run that later broke is still earned. Every rule uses the same counted time as the rest of
ForkYou (`docs/tracking.md`), so idle time never earns a badge.

**Stored, never taken away.** A `user_badges` table holds one row per earned badge
(`user_id`, `badge`, `earned_at`, `seen_at`). Rows are only ever added; changing a rule later
doesn't remove earned badges. They're deleted with the account. `seen_at` lets the web celebrate a
new badge once ("You earned Bonfire!", with Ember) and then stop.

**Awarded where the data changes.**

- After an upload is stored, the API checks that user's streak, hours, moment and Polyglot rules
  from the `daily_stats` rollup and the new sessions. It's idempotent (insert if missing), runs
  after the upload's transaction, and never fails the upload: a missed check is caught on the next
  one or by the backfill.
- Top 10 is awarded when the 7-day leaderboard refreshes, to the ten people on it. Hidden accounts
  aren't on the board, so they can't earn it.
- `db:award-badges` backfills everyone from their history. It runs once at launch, so nobody starts
  at zero, and is safe to run again.

**Your time zone is stored, so moments use your local time.** The API saves the IANA zone from the
latest `/v1/me/stats?tz=` request on your account (`users.time_zone`, null until then). It's used
for Night owl and Early bird and nothing else. Until it's known, those two can't be earned; they're
then judged in the zone known at the time, which is what "your local time" means for most people.

**Who sees what.**

- **You** see every badge you've earned, and progress on the rest ("12 of 30", "64 of 100 hours").
- **Everyone** sees your streak and hours badges: on your public profile (ADR 0012) and, with #40,
  pinned on your board row.
- **Moment badges are private unless you show them.** Night owl says when you code, so a new
  setting, "Show my moment badges", is off by default. Until you switch it on, only you see them,
  and they can't be pinned.
- **Hidden accounts** (ADR 0007) keep their badges, but none show publicly while hidden.
- Staff see the same as everyone else; badges add nothing to the staff lookup.

## Consequences

- Additive API and schema, each shipped with `docs/api.md`, `docs/data-model.md` and a generated
  migration: the `user_badges` table, `users.time_zone`, the `show_moment_badges` setting,
  `GET /v1/me/badges` (earned, unseen, progress), `POST /v1/me/badges/seen`, and the badges in the
  data export.
- New stored data: your time zone and your badges. `docs/extensions.md` → Privacy, the landing
  page's "Who sees what" table and the export description gain lines for them in the same change.
- Seven badges need artwork in the existing sticker style (Eternal, Seedling, Deep roots,
  Evergreen, Early bird, Polyglot, Top 10). They're designed on the brand board first, then
  exported to `apps/web/public/brand/` and listed in `docs/brand.md`.
- The check after each upload adds work to the busiest endpoint. It reads the rollup, not raw
  sessions, apart from the new sessions for the time-of-day rules; measure it with the load test and
  record it in `docs/performance.md` before launch.
- The web gets a Badges card on the profile, the "earned" toast (the first use of the Toast
  primitive), and the setting in Settings → Privacy. The extension doesn't change.
