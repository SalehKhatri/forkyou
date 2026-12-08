# 0015: Row styles, titles and pinned badges

**Status:** accepted · **Date:** 2026-12-08 · Builds on [ADR 0014](0014-badges.md)

## Context

Badges (ADR 0014) are earned, but nobody else sees them yet. #40 lets people show them where
everyone looks: their row on the leaderboard. The brand board's round 8 ("Customise your entry")
and the profile design ("Your row on the board", with "Customise your row") settled what that
looks like:

- a **row style**, which colours the whole row;
- a **title**, a line under the name;
- up to **three pinned badges**, in a Badges column.

The six styles already exist as utilities in `globals.css` (Plain, Neon, Ember, Night, Pixel,
Gold), and the landing page shows them with made-up rows.

Two things make this more than decoration:

- **Ranking must not change.** A row looks different; it never moves.
- **Free text would need moderation,** and some badges describe private habits. ADR 0014 keeps moment
  badges (Night owl, Early bird, Weekend warrior, Marathon) private unless you choose to show them,
  and a Night row or a "Night owl" title would give that away.

## Decision

**Presets only, each unlocked by a badge.** Nothing is typed, so there's nothing to moderate. The
styles and titles are defined once in `packages/shared`, next to the badge catalogue, so the API
checks exactly what the web offers.

| Row style | Unlocked by                |
| --------- | -------------------------- |
| Plain     | everyone                   |
| Neon      | Seedling (1 hour)          |
| Ember     | Kindling (7 days in a row) |
| Night     | Night owl ‡                |
| Pixel     | Deep roots (100 hours)     |
| Gold      | Top 10 (a week)            |

| Title             | Unlocked by                | Title             | Unlocked by     |
| ----------------- | -------------------------- | ----------------- | --------------- |
| First-hour club   | Seedling                   | Night owl ‡       | Night owl       |
| Streak keeper     | Kindling                   | Early bird ‡      | Early bird      |
| Unbroken          | Centurion (100 days)       | Weekend warrior ‡ | Weekend warrior |
| Year-rounder      | Eternal (365 days)         | Marathoner ‡      | Marathon        |
| Hundred-hour club | Deep roots                 | Polyglot          | Polyglot        |
| Evergreen         | Evergreen (1,000 hours)    | Seven-day week    | Perfect week    |
| Top-10 regular    | Top 10, tier II (10 weeks) | Comeback kid      | Comeback        |
| Podium finisher   | Podium                     | Veteran           | Anniversary     |
| Champion          | Champion                   |                   |                 |

‡ Comes from a moment badge.

**Your choice is stored on your account.** `users` gains `row_style` (default `plain`), `title`
(null for none) and `pinned_badges` (up to three badge ids, default empty).

- A pinned badge is an id, not a tier: it always shows the highest tier you've earned, so pins grow
  with you without being picked again.
- Saving checks every choice against your `user_badges`. A style, title or pin you haven't earned is
  a `400 locked`. Badges are never taken away (ADR 0014), so a saved choice can't become invalid.

**Moment badges stay private unless you show them.** A style, title or pin that comes from a moment
badge can be chosen only while "Show my moment badges" is on. If you switch it off, your public
row drops them (Plain, no title, the moment pins left out) without forgetting your choice, and they
come back when you switch it on again.

**The leaderboard carries them.** Each entry in `GET /v1/leaderboard` gains `style`, `title` and
`badges` (`[{ badge, tier }]`, at most three). They're additive with defaults (`plain`, `null`,
`[]`), so shipped extensions and older clients keep working. The style and title come with the
`users` row the query already joins. The pins' tiers come from one more query over the 100 users on
the board, inside the cached refresh (ADR 0006), so a request pays nothing extra. Ranking is
unchanged: the same query, the same order.

**Customised from the profile.** The profile's "Your row on the board" card shows your row as
everyone sees it. "Customise your row" opens the round 8 editor in a dialog, with the styles,
titles and badges you've earned and the locked ones greyed out with what unlocks them, and a live
preview of your row among others. The dialog uses the Radix Dialog primitive, the approved choice
for dialogs.

## Consequences

- **Additive API and schema**, each shipped with `docs/api.md`, `docs/data-model.md` and a generated
  migration:
  - the three `users` columns;
  - `PATCH /v1/me/row` to save them, validated against your badges, and the same fields on `/v1/me`;
  - `style`, `title` and `badges` on leaderboard entries;
  - the choices in the data export.
- **Nothing new is collected:** these are choices you make, shown where you made them public.
  `docs/extensions.md` → Privacy and the landing page's "Who sees what" table gain a row for badges
  and row styles, now that they're public.
- **The web:**
  - `BoardRow` draws the style, title and pins everywhere a row is shown, using `badgeArt()`
    (ADR 0014's artwork rules);
  - the board gains the Badges column from the leaderboard design, hidden on small screens;
  - the profile gets the "Your row on the board" card and the editor;
  - "Show my moment badges" previews its effect on your row.
- **Hidden accounts** (ADR 0007) aren't on the board, so their rows show nowhere. Public profiles
  (ADR 0012, #94) will show the same row.
- **Load:** a slightly larger cached leaderboard and one extra query per refresh. Measure it with the
  load test and record it in `docs/performance.md`.
- New styles or titles are a catalogue change in `packages/shared`, not a new ADR, as long as each is
  unlocked by a badge.
