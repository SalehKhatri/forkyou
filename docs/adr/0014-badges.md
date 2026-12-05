# 0014: Badges

**Status:** accepted · **Date:** 2026-12-05

## Context

Badges give people something to reach for beyond the leaderboard: a streak to keep, hours to
build up, a habit to show, a week to win (#39). They also feed row styles and pinned badges (#40),
public profiles (ADR 0012) and the share cards (ADR 0010). That makes them data, not decoration:
they need rules everyone agrees on, somewhere to be stored, and a clear answer to who sees them,
because some of them describe habits.

A handful of one-off badges that most people earn in their first week won't hold anyone for long,
so the set is wide and most badges have tiers, each harder than the last.

Some badges depend on the time of day or the local calendar, and the server only stores UTC
instants. The browser already sends its time zone with every stats request (`/v1/me/stats?tz=`),
but nothing keeps it.

## Decision

**Twenty badges in five families,** most in tiers: 31 tiers to earn, plus one Anniversary a year.
They're defined once in `packages/shared` (id, family, name, rule, thresholds) so the API and the
web agree. The first fourteen are designed on the brand board (round 9); the rest, and the tiers'
frames, are designed on the pages canvas.

| Family     | Badge           | Earned when                                                       | Tiers                 |
| ---------- | --------------- | ----------------------------------------------------------------- | --------------------- |
| Streaks    | Spark           | your longest streak reaches 3 days                                | one                   |
|            | Kindling        | … 7 days                                                          | one                   |
|            | Bonfire         | … 30 days                                                         | one                   |
|            | Centurion       | … 100 days                                                        | one                   |
|            | Eternal         | … 365 days                                                        | one                   |
| Hours      | Seedling        | 1 hour coded, all time                                            | one                   |
|            | Branching out   | 10 hours                                                          | one                   |
|            | Deep roots      | 100 hours                                                         | one                   |
|            | Evergreen       | 1,000 hours                                                       | one                   |
| Rank       | Top 10          | weeks finished in the top 10                                      | 1 · 10 · 50 weeks     |
|            | Podium          | a week finished in the top 3                                      | one                   |
|            | Champion        | a week finished at #1                                             | one                   |
| Moments    | Night owl       | nights with an hour or more coded between 00:00 and 05:00 local   | 5 · 25 · 100 nights   |
|            | Early bird      | mornings with an hour or more coded between 05:00 and 07:00 local | 5 · 25 · 100 mornings |
|            | Weekend warrior | weekends with time coded on both Saturday and Sunday              | one, at 10 weekends   |
|            | Marathon        | hours coded in one local day                                      | 6 · 9 · 12 hours      |
| Milestones | Polyglot        | languages with an hour or more each in one calendar week          | 5 · 8 · 12 languages  |
|            | Perfect week    | calendar weeks with time coded on all seven local days            | 1 · 10 · 52 weeks     |
|            | Comeback        | a 7-day streak right after 30 or more days without coding         | one                   |
|            | Anniversary     | each full year on ForkYou with at least 100 active days in it     | one per year          |

The definitions behind the table:

- **Days and weeks.** Days are local calendar days, as on the profile. Calendar weeks run Monday to
  Sunday: in your time zone for Perfect week and Weekend warrior, in UTC for Polyglot and the rank
  badges, which come from the leaderboard's UTC rollup.
- **Streak badges** use your longest streak, so a badge earned on a run that later broke is still
  earned.
- **Counted time only.** Every rule uses the same counted time as the rest of ForkYou
  (`docs/tracking.md`), so idle time never earns a badge.
- **Marathon doesn't override anything.** A 12-hour day is still subject to the anti-inflation rules
  and the staff review queue.

**Stored, never taken away.** A `user_badges` table holds one row per earned tier (`user_id`,
`badge`, `tier`, `earned_at`, `seen_at`). Anniversary's tier is the year number, so it keeps
growing.

- **Rows are only ever added.** A later rule change doesn't remove earned badges. They go only when
  the account is deleted.
- **`seen_at`** lets the web celebrate a new badge once ("You earned Bonfire!", with Ember) and then
  stop.

**Awarded where the data changes.**

- **After each upload.** Once an upload is stored, the API checks that user's streak, hours,
  moments, Marathon, Polyglot, Perfect week, Comeback and Anniversary rules. It works from the
  `daily_stats` rollup, plus the new sessions for the time-of-day rules.
  - It's idempotent (insert if missing) and runs after the upload's transaction.
  - It never fails the upload: a missed check is caught on the next one or by the backfill.
- **At the end of each week.** The rank badges are awarded once a calendar week is over. The first
  leaderboard refresh after Monday 00:00 UTC ranks the week that just ended from the rollup, then
  awards Top 10, Podium and Champion tiers.
  - The results live in `user_badges`, so no snapshot table is needed (ADR 0006).
  - Hidden accounts aren't ranked, so they can't earn rank badges.
- **At launch.** `db:award-badges` backfills everyone from their history, so nobody starts at zero.
  It's safe to run again.

**Your time zone is stored, so local rules use your local time.** The API saves the IANA zone from
the latest `/v1/me/stats?tz=` request on your account (`users.time_zone`, null until then). It's used
for the badges' local days, nights, mornings and weeks, and nothing else. Until it's known, those
rules use UTC. After that, they use the zone known at the time, which is what "your local time"
means for most people.

**Who sees what.**

- **You** see every badge and tier you've earned, and progress on the rest ("12 of 30",
  "18 of 25 nights").
- **Everyone** sees your streak, hours, rank and milestone badges: on your public profile
  (ADR 0012) and, with #40, pinned on your board row.
- **Moment badges are private unless you show them.** Night owl, Early bird, Weekend warrior and
  Marathon describe when and how long you code. A new setting, "Show my moment badges", is off by
  default; until you switch it on, only you see them, and they can't be pinned.
- **Hidden accounts** (ADR 0007) keep their badges, but none show publicly while hidden.
- **Staff** see the same as everyone else; badges add nothing to the staff lookup.

## Consequences

- **Additive API and schema**, each shipped with `docs/api.md`, `docs/data-model.md` and a
  generated migration:
  - the `user_badges` table, `users.time_zone` and the `show_moment_badges` setting;
  - `GET /v1/me/badges` (earned tiers, unseen ones, progress) and `POST /v1/me/badges/seen`;
  - the badges in the data export.
- **New stored data:** your time zone and your badges. `docs/extensions.md` → Privacy, the landing
  page's "Who sees what" table and the export description gain lines for them in the same change.
- **Artwork:**
  - the brand board's round 9 supplies the first fourteen, now also on the pages canvas;
  - the new badges, and a frame for each tier (one design per badge, with the frame showing the
    tier), are designed on the pages canvas before they're exported to `apps/web/public/brand/`;
  - all of it is listed in `docs/brand.md`.
- **Load on uploads.** The check after each upload adds work to the busiest endpoint. It reads the
  rollup, not raw sessions, apart from the new sessions for the time-of-day rules. Measure it with
  the load test and record it in `docs/performance.md` before launch. The weekly rank job runs once
  a week over one week's rollup.
- **The web** gets a Badges card on the profile, the "earned" toast (the first use of the Toast
  primitive), and the setting in Settings → Privacy. The extension doesn't change.
