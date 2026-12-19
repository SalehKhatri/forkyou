# Brand

**Version 2.** How ForkYou looks and sounds, for anyone building the web app, the extensions or
anything else with the name on it. The tokens live in
[`apps/web/src/app/globals.css`](../apps/web/src/app/globals.css) and the artwork in
[`apps/web/public/brand/`](../apps/web/public/brand/). Version 2 adds what the landing, leaderboard
and profile page designs settled: where the pixel font goes, how Ember behaves, and the patterns for
charts, badges and the board. When a design changes a rule, it changes it here too.

## The idea

**Calm by default, playful when you win.** ForkYou is a tool developers keep open all day, so the
base is quiet: graphite, white, one accent, plain Geist. The fun lives in a thin layer on top: a
scoreboard for numbers, stickers for the things you earn, and a mascot for the moments that matter.
Students and working developers are both the audience: approachable, never childish.

## Logo

| File                                                        | Use                                                                                                                                                                                                        |
| ----------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [`logo.svg`](../apps/web/public/brand/logo.svg)             | The mark: a cyan flame with a clock in it. The flame is the energy (and its two tips the fork in the name); the clock is what ForkYou measures. A white die-cut edge makes it a sticker on any background. |
| [`logo-mono.svg`](../apps/web/public/brand/logo-mono.svg)   | One colour (`currentColor`), with the clock cut out. For places that allow one colour: a print, an embossed surface, a monochrome UI.                                                                      |
| [`apps/web/src/app/icon.svg`](../apps/web/src/app/icon.svg) | The favicon: thicker outline, bigger clock, no hands, so it still reads at 16 px.                                                                                                                          |

- The **wordmark** is `fork` in Bricolage Grotesque 800 followed by `you` in Instrument Serif
  italic in the accent colour: **fork*you***. "You" is the point.
- Use the mark at 24 px or more; below that, use the favicon. Keep clear space of a quarter of the
  mark's width around it.
- Don't recolour, outline, rotate past a slight tilt, or put it on a busy image.

## Colour

| Token                      | Light                | Dark                 | Role                                                                              |
| -------------------------- | -------------------- | -------------------- | --------------------------------------------------------------------------------- |
| `bg`                       | `#f6f8f9`            | `#0a0e12`            | Page                                                                              |
| `surface`, `surface-2`     | `#ffffff`, `#eef3f5` | `#11171d`, `#151d24` | Cards, wells                                                                      |
| `border`                   | `#e1e6ea`            | `#22303a`            | Hairlines                                                                         |
| `fg`, `muted`              | `#0c1116`, `#56616b` | `#e8eef2`, `#92a1ad` | Text                                                                              |
| `accent`                   | `#0e7490`            | `#22d3ee`            | **You and your time**: links, primary buttons, your row, the clock                |
| `accent-hover`             | `#155e75`            | `#67e8f9`            | Primary buttons under the pointer                                                 |
| `field`                    | `#7a8590`            | `#5b6b78`            | Borders of inputs, selects and switches: 3:1 against the page, as inputs need     |
| `win`                      | `#fbbf24`            | `#fbbf24`            | **Wins**: streaks, bests, medals, friends. Always a fill with `win-fg` text on it |
| `win-text`                 | `#b45309`            | `#fbbf24`            | Amber as text, where it has to be                                                 |
| `led`                      | `#070a0d`            | `#070a0d`            | Scoreboard panels (`led-matrix`), dark in both themes                             |
| `led-off`, `led-raised`    | `#151d24`, `#0d1318` | `#151d24`, `#0d1318` | On LED panels: unlit lights and heatmap cells; tiles raised off the panel         |
| `led-line`, `led-muted`    | `#1f2a33`, `#92a1ad` | `#1f2a33`, `#92a1ad` | On LED panels: the tiles' borders; secondary text                                 |
| `led-online`               | `#4ade80`            | `#4ade80`            | The "coding now" dot on LED panels, bright in both themes                         |
| `led-night`, `led-evening` | `#6366f1`, `#fb923c` | `#6366f1`, `#fb923c` | Tints of the heatmap's Night and Evening bands (Morning is `win`, Afternoon cyan) |
| `danger`                   | `#dc2626`            | `#f87171`            | Destructive actions and errors only. A fill with `danger-fg` text on it           |
| `danger-hover`             | `#b91c1c`            | `#fca5a5`            | Danger buttons under the pointer                                                  |
| `danger-text`              | `#b91c1c`            | `#f87171`            | Danger as text and outlines, including on `danger-soft`                           |
| `danger-soft`              | `#fef2f2`            | `#2b1517`            | Behind error notices and the delete-account box                                   |
| `online`                   | `#16a34a`            | `#4ade80`            | The "coding now" dot, and nothing else                                            |
| `medal-silver`             | `#cbd5dc`            | `#cbd5dc`            | Rank 2 on the board (rank 1 is `win`)                                             |
| `medal-bronze`             | `#d08a55`            | `#d08a55`            | Rank 3 on the board                                                               |
| `win-deep`                 | `#f59e0b`            | `#f59e0b`            | The deep end of the Ember share-card gradient (with `win`)                        |
| `sticker-edge`             | `#ffffff`            | `#ffffff`            | The white die-cut edge of stickers, white in both themes                          |

Every text colour meets 4.5:1 against the surfaces it's used on. Light-mode cyan text is the darker
`#0e7490` for that reason; the bright `#22d3ee` is for dark mode, the mark and glows. In the same
way, `danger-text` and `win-text` are the shades of red and amber that pass as text. Don't add
colours: if a design needs one, it needs a token and a line in this table first. The one exception is
the landing page's editor mock, which uses VS Code's own Dark+ colours so it looks like the real
editor; they're scoped to `.vsc` in `globals.css` and used nowhere else. The development
only page `/dev/ui` shows every component in both themes.

## Type

| Role            | Font                    | Tailwind            | Rules                                                                                      |
| --------------- | ----------------------- | ------------------- | ------------------------------------------------------------------------------------------ |
| Reading         | Geist                   | `font-sans`         | Body, labels, buttons, everything that isn't one of the below                              |
| Code, commands  | Geist Mono              | `font-mono`         | Install commands, keys, technical values                                                   |
| Headlines       | Bricolage Grotesque 800 | `font-display`      | Page and section headings, tight tracking (`-0.04em`)                                      |
| One accent word | Instrument Serif italic | `font-serif italic` | At most one word per heading, in the accent colour: "Every minute in the editor _counts._" |
| Scoreboard      | Geist Pixel             | `font-pixel`        | Ranks, times and labels on a dark LED panel, and nothing else. 14 px or larger             |
| Big figures     | Bricolage Grotesque 700 | `font-display`      | Numbers on light surfaces (your rank, today's time, a streak count), with `tabular-nums`   |

All five are loaded with `next/font`, so they're self-hosted and the browser never calls Google.

The pixel face only belongs on the scoreboard. Set large on a white card it looks like a gimmick, so
figures there use Bricolage with tabular numerals. Columns of times (the board, day-by-day rows) use
`tabular-nums` too, so digits line up.

## Motifs

- **The scoreboard.** Rankings and live figures sit on a dark LED panel (`led-matrix`) with pixel
  numbers; cyan glows for you (`glow-accent`), amber for wins (`glow-win`). It's dark in light mode
  too: a scoreboard is lit, not printed. A hairline `border` gives it an edge on the dark page,
  where the panel and the page are almost the same black.
- **Stickers.** Anything you _earn_ or that represents ForkYou is a die-cut sticker: a white edge,
  ink outlines, flat fills (`sticker` adds the shadow). Badges, the streak flame and Ember are
  stickers. Ordinary UI isn't.
- **The progress underline.** One key word in a headline can sit on a bar that's partly filled,
  like a timer. Use it once per page at most.
- **The streak flame** ([`streak-flame.svg`](../apps/web/public/brand/streak-flame.svg)) is the
  logo's flame in warm colours: amber outside, cyan inside. It marks streaks and nothing else, so
  a streak never looks like the brand mark. Its grey outline,
  [`streak-flame-ghost.svg`](../apps/web/public/brand/streak-flame-ghost.svg), marks the days of
  your record run still ahead of you on the streak track.
- **Language logos.** Languages are shown by their official logos (Devicon, MIT), never redrawn or
  recoloured: the top four, then "+3" for the rest. Logos that are mostly black (Rust, Markdown)
  are inverted wherever the surface is dark, in dark mode and on LED panels, so they stay visible.
  A language without a fitting logo (SQL has none that isn't a database vendor's) gets a neutral
  `<>` icon. Use `LanguageLogo` and `LanguageLogos` from `@/components/ui`; the names and logos
  live in `apps/web/src/lib/languages.ts`.

## Pages

What the page designs settled, for anything new:

- **Specific, not generic.** If a section would look the same on any other product's site (a row
  of three look-alike icon cards, plain text cards, an eyebrow, heading and three cards in every
  section), it isn't ForkYou yet. Use the playful layer (stickers, LED panels, Ember) where it
  earns its place, and a plain, dense form (a real table) for facts. Don't overdo it either.
- **Show, don't explain.** A preview shows the result itself, live: the chip with its dot and
  language logo, changing as the switches change, not a sentence describing what would happen.
- **Say each thing once.** A section doesn't repeat what the one next to it already shows.
- **Nothing is "soon".** ForkYou launches when every feature is built, so pages show features as
  they'll be, never a "coming soon" placeholder.
- **Inspired, never copied.** Take principles from other products, never their fonts, motifs or
  exact motion.
- **Made for every width.** Phones get a layout designed for them, not a shrunken desktop. Tap
  targets are at least 44 px; names and numbers keep their room at every width.

## The board

- **One list, no podium.** Every rank is a row, so the top three still show their row style and
  badges. Ranks 1 to 3 get a medal with the number on it: `win` (gold), `medal-silver`,
  `medal-bronze`.
- **Your row is unmistakable**, whatever style it wears: a cyan ring with a glow, a "YOU" tag on its
  top edge and Ember peeking over the corner. Every other row style must stay distinguishable from it.
- **Columns have headers** (rank, developer, badges, top language, time). "Everyone / Friends" are
  tabs inside the board (`TabList variant="led"`: underlined words, the chosen one white with a cyan
  line); the time window is one dropdown, and changing it keeps the tab. The tab is in the address
  (`?board=friends`).
- **The friends board** ([ADR 0017](adr/0017-friends.md)) is the same board: the same rows, medals
  and your row, for you and your friends. Your spot follows the tab: "1st of 3 · 3h 38m" and the
  friend to pass next, with no top-10 goals (they mean nothing among five people) and no share
  button. While it's only you, the board says so and links to your friend link. Beside it, the
  side card shows the board you're not looking at, so the column never repeats the board and keeps
  its size: on Everyone, "Your friends" (the top five with rank and time, your row tinted, "Invite
  a friend"); on Friends, "Top of the board". Numbers use the display font, not the pixel one:
  it's a light card. Signed out, the Friends tab's "Sign in" brings you back to it.
- **Your spot is a separate light card**, not a slice of the board: your rank and time, then goals
  from your neighbours as progress bars ("Pass tove for #11, 1h 18m to go", "Reach the top 10"), then
  Ember.
- **The whole top 100, as one list.** No paging or loading on scroll: the API sends all 100 at once,
  so the list stays findable with the browser's search and its length is clear to screen readers.
  The column headers stay in view while you scroll.
- **A row is one link, to the person's profile** ([ADR 0012](adr/0012-public-profiles.md)), or to
  a switched-off profile's private page ([ADR 0019](adr/0019-private-profiles.md)), when the board
  says there's one to show (`hasProfile`). The name is the link, and its `::after` covers
  the whole row, so a click anywhere opens `/u/<username>`, the focus ring goes round the row, and
  nothing in the row is a second control. The pinned badges sit above it so their names still show
  on hover; that small spot isn't clickable. A plain row lights up on hover like an LED tile
  (`led-off` with a `led-line` border); a styled one keeps its colours. Copies of a row (the
  previews in Settings and on the profile, the rows on someone's own profile) never link.

- **Columns follow the board's own width**, not the window's (container queries): from 288 px a
  row shows the avatar, from 448 px its pinned badges and its top language's logo, and from 672 px
  the language's name too, so a row in a narrow card never squeezes out the name. The time never
  wraps: its column fits a month's "123h 45m", and its LED digits grow with the row.
- **Movement sits after the name**, with the online dot, Ember's flame and Night's moon, never in
  the rank column ([ADR 0016](adr/0016-rank-history.md)): an amber arrow and the places going up
  ("▲2"), a muted one going down ("▼1", never red: dropping a place isn't failing), an amber
  "NEW" for someone with no time back then, and nothing when unchanged. All three are the pixel
  font at its 14 px floor, so they read as one mark; the arrow is the one on the landing hero's
  "You passed linus" sticker, and a styled row draws the mark in its own rank colour. On a board
  under 512 px the name needs the room, so it drops to the line under the name, beside the title. Screen readers hear "Up 2 places since yesterday".
  The 24-hour board compares with an hour ago, the others with yesterday. ADR 0016 sketched it
  "next to the rank" and amber on every row; in design review, marks under the rank or medal
  cluttered the rank column and amber vanished on the Gold row, so it moved here and styled rows
  use their own colour. ADR 0016 left the exact drawing to this file.
- **Passing someone is named only on the board**, once: your spot says "Up 1 place since
  yesterday." and Ember, right beside it, leads with "You passed demo. You're #2 this week." The
  profile's tile says only "Up 1 place since yesterday."

The board is `Board` and `BoardRow` in `apps/web/src/components/board/`; the goals and Ember's lines
are pure functions in `src/lib/board.ts`. `/dev/ui` shows it with the made-up people in
`src/lib/sample-board.ts`, four of them in row styles and a few with movement (up, down, new, and
"you" passing ken).

### Someone's profile

`/u/<username>` is built from your own profile's parts, showing only what ADR 0012 makes public,
and says each thing once. The header has their name, top language (board rows under 448 px hide
it) and whether they're coding now, with Ember; the rank is on the board panel right under it.

Then their row on each board they're in the top 100 of, on a full-width LED panel, so the rows keep
their avatars and names on a phone. Each board's name links to that board. The rows show no top
language: the header names the week's, the API sends only that one, and on the other boards it
could differ, so a row would disagree with its board. There are no tiles: they only repeated the board. Then the
streak, then the badges they've earned, never progress.

Ember talks about them in the third person, from the response's numbers: a place in the top 3
first, then coding now, then their week. A place further down, and the streak, she leaves to the
panel and the card that show them. That card shows the number and that many flames, on a track to
the next ten, so a short streak doesn't look like it fell short. There's no start date, record,
"Today" or flickering last flame: which days someone coded stays theirs. A streak of 0 is muted, not
amber. If it's your own page, a notice says everyone sees it like this and links to the switch. It's
`PublicProfile` in `apps/web/src/components/profile/`, its words in `src/lib/public-profile.ts`.

A switched-off profile shows everyone but friends its private page (ADR 0019,
`PrivateProfileCard`): one centred card, laid out like the card a friend link opens, with the
avatar, the name, a neutral "Private profile" pill, Add friend, and Ember with the next step, since
the pill already says it's private ("Friends see ada's boards, streak and badges."). Nothing else:
no ranks, time, streak, badges or row. On your own, a notice as wide as the card says everyone but
your friends sees only this and links to the switch, and Ember stays out of it.

In Settings → Privacy, the "Public profile" switch shows its result in the preview: the address to
share (this site's host and `/u/<username>`; on a narrow screen the host gives way, never the name)
as a live link marked "Public"; still a live link while it's off, marked "Private", since friends
see the profile and everyone else its private page (ADR 0017, ADR 0019); or struck through with
"404 not found" while staff hide the account, which hides it from everyone.

### Friends

Friends (ADR 0017) are built from the same parts as the rest of the site:

- **Add friend** sits under the name on someone's profile (`FriendButton` in
  `src/components/friends/`), on its own full-width row below the avatar on phones so its buttons
  stay on one line: the primary button to ask, then a "Request sent" pill with Cancel, Accept and
  Decline when they asked you, a win-coloured "Friends" pill (becoming friends is a win), or
  "Unblock in Settings" if you blocked them. Signed out, it signs you in and brings you back.
- **Your friends** are on your own profile ([ADR 0018](adr/0018-friends-on-your-profile.md)): "3 friends" in the header's muted line, with a
  win-coloured count beside it when requests are waiting for you (`FriendsDialog`). It opens a
  dialog with requests for you, requests you sent and your friends. Settings shows "You haven't
  blocked anyone." rather than an empty space.
- **Notifications** arrive live on every page (ADR 0017). Requests waiting for you are a
  win-coloured count on your avatar, ringed in the page colour so it reads on top of it, and on
  Friends in the account menu, which opens that dialog (`/dashboard?friends`). A toast with their
  avatar says what happened: "linus sent you a friend request." as it's sent, and "ada accepted
  your friend request." (or "ada and 2 others…") when it happens or the next time you open
  ForkYou, once. The request toast only tells you; you answer in the dialog.
- **Settings → Friends** (`FriendsSettings`) is one card, laid out like Your editor: your friend
  link, then the people you blocked. A new link is shown once in the API key's amber callout, with
  Copy, since only its hash is kept.
- **Each group** (`FriendGroups`, in the dialog and in Settings) lists rows with an avatar, a muted
  line saying when ("Asked 2 Dec 2026", "Friends since 3 Dec 2026") and the actions in one column
  on the right, even when they wrap under the name. Remove is a quiet button in red text, since it's
  on every friend's row.
  Only friends link to a profile: anyone else's page would show them less than the row does (a
  private page), or nothing if staff hid them. Removing a friend asks inline
  first, across the row like revoking a key; nobody is ever told. After each change, focus moves to
  the control that replaced the one you pressed, or to the list if the row left.
- **A friend link** opens `/f/<token>`. When you may see the owner's profile (it's public, or
  you're already friends), it's a banner tinted with the accent (`bg-accent-soft`, so it reads as the invite, not one
  more white card) saying where you stand ("ada wants to race you.", from
  `friendLinkLine` in `src/lib/friends.ts`) with Add friend, then their whole profile, so you know
  who you're adding. Her line is plain text there, since the profile has Ember already. When you
  may not, it's one centred card: their avatar, name, Add friend and Ember. Add friend goes
  through the link, so it reaches them even when their profile is off. Signed out, the card says
  someone wants to race you and Ember offers to tell you who, with the same "Continue with GitHub"
  button as `/login` (`GitHubSignIn`); you come back after signing in. A dead link (replaced,
  turned off, never real, or its owner blocked you) gets one page for all four, "This friend link
  doesn't work any more" with a sad Ember, still a 404, so it can't tell anyone which it was.

## Charts

Each chart reads without a legend: you can tell what a mark means by looking at it, or by clicking
it.

- **Day by day**: one row per day, each LED light is 30 minutes, the time at the end. Today is cyan
  and called "Today", the best day amber. Over a year there's a row per month instead, each light 10
  hours. Every view shows seven rows at a time, newest first, with labelled Earlier and Later
  buttons. Pages run on from the first row with no gaps, and every page is full: only the newest,
  which always ends today, overlaps the page before it. So the panel never changes height. The
  lights keep one scale across the whole range, so pages compare. Clicking a row makes Ember comment
  on it against your daily (or monthly) average.
- **When you code**: 7 rows by 24 hours of rounded squares under Night, Morning, Afternoon and
  Evening bands, with hour labels every three hours. A square is brighter the closer it is to a full
  hour; over 30 days or a year that's a full hour _every week_, and the legend says so. Clicking a
  square (or moving with the arrow keys) shows the day, the hour and the real total. It starts on
  your busiest hour, and Ember names your peak ("weekday afternoons, from 10 am to 6 pm").
- **Streak**: a track from day 1 to the next big badge. Growing flames up to today, the badges you've
  passed sitting on it, and your record as a striped "ghost run" ahead of you, ending in a "Record:
  19 days" pill on the line. Until badges exist (#39) the track runs to a round number of days past
  your record, and past 30 days each flame stands for several days so it stays about 30 wide.

The charts are `DayByDay`, `WhenYouCode` and `Streak` in `apps/web/src/components/charts/`, with
their rules and Ember's lines in `src/lib/day-rows.ts`, `heatmap.ts` and `streak-track.ts`. `/dev/ui`
shows them with made-up data in every range. The landing page's "Your week, at a glance" draws the
same charts read-only (`DayByDayPreview`, `WhenYouCodePreview`, `StreakPreview`) with the made-up
week in `src/lib/sample-week.ts`, so a visitor sees exactly what their profile will look like.

## Badges and row styles

Built in issues #39 and #40, and part of the launch: nothing on the site is marked "soon", because
ForkYou only goes live once every feature is built. The rules are in
[ADR 0014](adr/0014-badges.md). The artwork is one file per badge in `apps/web/public/brand/`
(`badge-<name>.svg`, for example `badge-night-owl.svg`): the streak and hours badges are the brand
board's round 9, the rest are designed on the pages canvas.

| Family     | Badge           | For                           | Look                                              |
| ---------- | --------------- | ----------------------------- | ------------------------------------------------- |
| Streaks    | Spark           | 3 days in a row               | Circle with a flame and sparkles                  |
|            | Kindling        | 7 days in a row               | Hexagon, the flame on a log                       |
|            | Bonfire         | 30 days in a row              | Shield with a bonfire on crossed logs             |
|            | Centurion       | 100 days in a row             | Gold scalloped seal with a crowned Ember          |
|            | Eternal         | 365 days in a row             | Ember in shades in a laurel wreath                |
| Hours      | Seedling        | 1 hour coded                  | Hexagon with a sprout: a git graph's first commit |
|            | Branching out   | 10 hours                      | The graph branches                                |
|            | Deep roots      | 100 hours                     | A dark hexagon, more branches and commits         |
|            | Evergreen       | 1,000 hours                   | Gold-edged, a full tree with a star               |
| Rank       | Top 10          | 1, 10, 50 weeks in the top 10 | Ink pin with a gold trophy                        |
|            | Podium          | a week in the top 3           | Ink pin with a three-step podium                  |
|            | Champion        | a week at #1                  | Gold shield with a crown and a trophy             |
| Moments    | Night owl       | 5, 25, 100 nights             | Indigo pin with a moon                            |
|            | Early bird      | 5, 25, 100 mornings           | Amber pin with a sun                              |
|            | Weekend warrior | both days on 10 weekends      | Cyan pin, the week's last two days lit            |
|            | Marathon        | 6, 9, 12 hours in one day     | Gold pin with a stopwatch                         |
| Milestones | Polyglot        | 5, 8, 12 languages in a week  | Cyan pin with code brackets                       |
|            | Perfect week    | 1, 10, 52 weeks of 7 days     | Ink pin with seven lit LEDs                       |
|            | Comeback        | a 7-day streak after a break  | Round, a flame inside a return arrow              |
|            | Anniversary     | each year with 100 days       | Ember in a party hat on a rosette                 |

Streak badges grow in shape and size, so the ladder reads at a glance. Badges you haven't earned are
shown greyed out with your progress ("12 of 30").

**Tiers grow the same way.** A tiered badge keeps one design and is mounted on more as you climb, so
a gold seal always means the hardest tier:

- **Tier I** is the pin on its own (`badge-night-owl.svg`).
- **Tier II** sits on a silver star, with sparkles (`badge-night-owl-2.svg`).
- **Tier III** sits on a gold seal with laurels, a star on top and a glow (`badge-night-owl-3.svg`).

Each carries a tag with its count (5, 25W, 12H). Tier I is drawn in a 120 box and tiers II and III in
a 160 box, so draw tier I at ¾ the size of the others (72 px next to 96 px) and the pin stays the
same size while the mount around it grows. Anniversary's file has no tag: the web adds the year
("2Y") on top, because it keeps counting.

**On the profile**, the Badges card (`BadgesCard` in `src/components/profile/`, its rules in
`src/lib/badges.ts`) shows the whole shelf in the catalogue's order. Each badge sits at the highest
tier you've earned, with what it was for ("25 nights") in accent. Badges you haven't earned are
greyed out, with your progress ("12 of 30"). An amber "Next" panel names the badge you're closest to,
with a bar and one plain line on what's left ("10 hours to go."). Every number comes from
`GET /v1/me/badges`. The stickers lean a little, never two neighbours the same way, and grow under the
pointer.

**When you earn one**, a toast says so once ("You earned Bonfire!", or "… and 2 more!") with the badge
itself, and the tier is marked seen. Moment badges are on your own shelf either way; "Show my moment
badges" in Settings → Privacy decides whether others see them.

**Your row on the board** sits beside the shelf on the profile: your row as everyone sees it, one
line saying what that is ("the Ember style (unlocked by Kindling), the title “Streak keeper” and 2
pinned badges"), and "Customise your row", which opens the editor (`YourRow` in
`src/components/profile/`, its rules in `src/lib/row-editor.ts`). The editor is round 8: your row
updating live among the people around you on this week's board, then the styles as swatches,
the titles and your badges as chips. What you haven't unlocked is dimmed with a lock and what
unlocks it ("Earn Top 10"). New moment choices stay locked while your moment badges are hidden;
ones already on your row stay pickable, marked as kept but hidden, and a pinned one can always be
unpinned. The Settings → Privacy preview shows what switching them changes. Both draw your row with
`RowPreview` (`src/components/board/`), so it looks the same in each.

Row styles are presets you unlock with badges, never free-form: Plain, Neon, Ember, Night, Pixel and
Gold ([ADR 0015](adr/0015-row-styles.md); which badge unlocks which is in
`packages/shared/src/row-styles.ts`). The presets are utilities in `globals.css` (`row-neon`,
`row-ember`, `row-night`, `row-pixel`, `row-gold`), each setting the row's background, edge and glow
and `--row-rank`, `--row-name`, `--row-title` and `--row-time` for its text. Ember adds a small
flame after the name, Night a moon, and Pixel sets the name in the pixel font. A row also carries a
title under the name (like "Streak keeper") and up to three pinned badges in the Badges column,
each at your best tier. On your own row the style replaces the cyan tint, and the ring, "YOU" tag
and Ember still mark it. Row styles are the only place the Night indigo appears, and they never
affect rank.

## Share cards

Images people post to show their numbers ([ADR 0010](adr/0010-share-cards.md)). They're presets, not
a designer: you pick a card, a size and a style, and that's it.

| Card        | The big figure             | Underneath                                                       |
| ----------- | -------------------------- | ---------------------------------------------------------------- |
| This week   | Time in the last 7 days    | Your rank, a row of lights per day, your streak, top 3 languages |
| Rank        | Your rank this week        | Your row lit on a board whose other rows are blank bars          |
| Streak      | Days in a row              | Flames up to today, then a faded run to your record              |
| Longest day | Your longest day this year | That day's lights against a row for your daily average           |

| Size   | Pixels      | For                                  |
| ------ | ----------- | ------------------------------------ |
| Square | 1080 × 1080 | Instagram and LinkedIn posts         |
| Story  | 1080 × 1920 | Instagram and TikTok stories         |
| Wide   | 1200 × 630  | X, Bluesky and Discord, side by side |

- **Every card has the same four parts**, top to bottom: the mark and wordmark, with your avatar
  and `@username` unless you turn them off; a label, the big figure and one line; the card's
  detail; and the footer, "Track yours at **forkyou.dev**" with Ember at the end. The footer is
  never cropped or covered: if a card is too full, its detail gives way first.
- **Three styles.** _Scoreboard_ is the LED panel (`led`), with pixel figures glowing cyan, or amber
  for streaks and longest days. _Daylight_ is `bg` with `accent` figures. _Ember_ is a `win` to
  `win-deep` gradient with `fg` text. Daylight and Ember aren't LED panels, so their figures are
  Bricolage with `tabular-nums`, like every other light surface.
- **Lights mean what they mean on the profile:** one light is 30 minutes, 16 lights fill 8 hours,
  and the best day is amber.
- **Ember sits in the footer**, never over a number, in the mood of the card: shades for a week or
  a rank, party for a streak or a longest day.
- **Only your numbers.** No project names, and no one else's name or time. That's why the _Rank_
  card blanks the rows around yours, and why there's no "share the leaderboard" card.
- **The share dialog** (`ShareDialog` in `src/components/share/`) sets out the four cards with Ember
  in the card's mood as each icon, the sizes as a segmented control, the styles as swatches, two
  checkboxes and the caption. Its preview is the real PNG from `/share/card`, so it can't differ
  from what you post. While a new one is drawn it says "Drawing your card…". Cards you can't make
  yet stay visible, dimmed, with the reason ("Get on this week's board"). Which cards it offers,
  and their captions, come from `/share/card/options`, read from the same inputs as the image, so
  the dialog doesn't grey out a card the image would draw, or offer one it refuses. Only a board
  refresh between the two requests can split them, and then "This card didn't draw" is right.
- **Where sharing starts:** the profile's Share button (opens on _This week_); "Share your rank" on
  your spot, on the week's board only, since the card is this week's rank; and a one-time nudge on
  the profile: an amber strip with Ember partying, "Spark, and 6 days in a row." or "6h 12m, your
  longest day this year.", and "Share it". A streak badge's nudge comes once, with the badge. The
  longest day's comes once that day, remembered in the browser.
- **Built from** `src/lib/share-cards.ts` (what each card says), `ShareCard` in
  `src/components/share/` (how it looks) and the `/share/card` route, which renders the PNG with
  `next/og`. The styles' colours are written out in `ShareCard`, because `next/og` has no CSS
  variables; they match the tokens above. Mostly-black language logos sit on a light tile on
  Scoreboard instead of being inverted, because `next/og` can't filter images.

## Dialogs

A dialog is for something that needs your full attention for a moment: confirming what can't be
undone (name the thing in the button: "Revoke key"), an editor like "Customise your row" (`Dialog`
in `src/components/ui`, `size="lg"`), or a short list you manage from somewhere it's counted, like
your friends from "3 friends" on your profile. It sits on a dimmed page as a surface card with a
title, an optional line under it and a close button, which stay in view while a long one scrolls.
Focus stays inside while it's open, Escape closes it, and focus goes back to what opened it (the
Radix Dialog primitive).

## Toasts

A toast confirms something quietly and leaves by itself (`Toast` in `src/components/ui`): an ink pill
(`bg-fg`, `text-bg`) at the bottom of the screen that pops up once, stays while the pointer or focus is
on it, and has a dismiss button. It's a polite status, so screen readers hear it without losing their
place. Never put anything in a toast that the user has to act on; that's a `Notice` or a dialog. The
"earned" toast for badges and the friend toasts (The board → Friends) are the ones there are. Every
toast goes into the one `ToastArea` in the layout (`InToastArea`), so two at once stack rather
than overlap. Its line is semibold, balanced so a long one doesn't leave a word alone.

## Ember, the mascot

A chubby warm flame with a face (working name). Ember lives on the website, never inside the editor:
the extension's only UI is a clock and today's time in the status bar. She reacts to you and to what
you're looking at; she isn't decoration.

- **She talks** in a speech bubble, with a brief "…" before each line. What she says comes from your
  real numbers ("1h 18m to pass tove"), never invented ones.
- **She answers.** Click her for her next line. Where a page has a chart, she comments on what you
  click.
- **She's alive.** A slow breathing loop at rest, a hop when she speaks. Under reduced motion she
  stays still and the text simply changes.
- **She shows up where you are**: the dashboard header, your row on the board, next to your spot, on
  the streak track at today.

| File                                                            | When                                       |
| --------------------------------------------------------------- | ------------------------------------------ |
| [`ember-happy.svg`](../apps/web/public/brand/ember-happy.svg)   | Default: sign-in, the dashboard header     |
| [`ember-focus.svg`](../apps/web/public/brand/ember-focus.svg)   | While you're coding                        |
| [`ember-party.svg`](../apps/web/public/brand/ember-party.svg)   | A streak day, a badge earned               |
| [`ember-shades.svg`](../apps/web/public/brand/ember-shades.svg) | A personal best, a top-10 week             |
| [`ember-sleep.svg`](../apps/web/public/brand/ember-sleep.svg)   | Nothing tracked yet, empty states          |
| [`ember-sad.svg`](../apps/web/public/brand/ember-sad.svg)       | A streak just ended. Gentle, never shaming |

## Voice

Plain and calm, with a wink when you win. Short sentences, real numbers, no hype.

- Streak: "Five days in a row. Keep it going tomorrow."
- Rank: "You passed linus. You're #11 this week."
- Empty: "Nothing on the board yet. Open a file and start working."
- Error: "This API key was revoked. Create a new one in Settings."
- Ember, after a break: "Quiet for two minutes, so I closed the session at your last keystroke."
- Never guilt people for a broken streak or a slow week, and never compare anyone to a named person
  except on the leaderboard itself.

## Light and dark

**Light is the default** for everyone, whatever their OS is set to. Dark is a choice: the toggle in
the header switches it and remembers it in a first-party `fy_theme` cookie, so the server renders the
right theme on the first paint with no flash. The new theme spreads out in a circle from the toggle
(View Transitions API), and the sun-and-moon icon morphs with it. With reduced motion, or in a browser
without view transitions, the switch is instant. Every token has a light and a dark value; never
style one theme only.

## Motion

Motion is feedback, not decoration: a number that ticks up, a ring that fills, a sticker that pops
when you earn it. Buttons lift a pixel on hover and press on click; linked cards lift 2 px; stickers
grow a little under the pointer. Keep it under a second, never fade content in on scroll, and turn it
all off under `prefers-reduced-motion`. The exceptions are slow ambient loops (Ember breathing, the
live ticker, floating hero stickers, today's flickering streak flame, the gentle pulse of a loading
`Skeleton`); they stop under reduced motion too. Animate `transform`, `opacity` and colour, never
width, height or margin, which make the page jump.

The landing hero's stickers are spread over its free space, on both sides, in one fixed
arrangement that everyone sees, at different sizes, never straight and leaning the other way from
their neighbours. They never cover the headline, the buttons or a number on the board, and are
never cut off by the window's edge: they show from 1280 px, and the one hanging off the board's
right edge only from 1344 px, where there's room beside the hero for it. Under the
pointer they pop up, straighten and tilt towards the cursor in 3D; under reduced motion they keep
their place and only grow a little.

## Regenerating the PNGs

The extension icon, the Apple touch icon and the social image are PNGs, because the Marketplace and
social sites don't take SVG. They're rendered from the SVGs above with headless Chrome. After
changing the logo, run:

```bash
bash apps/web/scripts/render-brand-pngs.sh
```

| File                                   | Size                    |
| -------------------------------------- | ----------------------- |
| `extensions/vscode/media/icon.png`     | 256 × 256, transparent  |
| `apps/web/src/app/apple-icon.png`      | 180 × 180, on `#0c1116` |
| `apps/web/src/app/opengraph-image.png` | 1200 × 630              |

It finds Chrome or Chromium on its own (set `CHROME=/path/to/chrome` otherwise). The social image
loads its fonts from Google Fonts, so it needs a network connection.
