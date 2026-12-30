# Brand

How ForkYou looks and sounds. Tokens: [`globals.css`](../apps/web/src/app/globals.css); artwork:
[`apps/web/public/brand/`](../apps/web/public/brand/); all components in both themes:
<http://localhost:3000/dev/ui> (with `pnpm dev`). This is the why: change it with the design.

## The idea

**Calm by default, playful when you win.** It's open all day, so the base is quiet: graphite, white,
one accent, plain Geist. The fun is a thin layer on top: a scoreboard for numbers, stickers for what
you earn, a mascot for the moments that matter. Approachable for students and pros, never childish.

## Logo

| File                                                        | Use                                                                                                                                                           |
| ----------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [`logo.svg`](../apps/web/public/brand/logo.svg)             | A cyan flame with a clock in it: the energy (its two tips are the fork) and what ForkYou measures. A white die-cut edge makes it a sticker on any background. |
| [`logo-mono.svg`](../apps/web/public/brand/logo-mono.svg)   | One colour (`currentColor`), clock cut out: prints, embossing, monochrome UI.                                                                                 |
| [`apps/web/src/app/icon.svg`](../apps/web/src/app/icon.svg) | The favicon: thicker outline, bigger clock, no hands, so it reads at 16 px.                                                                                   |

- **Wordmark**: `fork` in Bricolage Grotesque 800, `you` in accent Instrument Serif italic:
  **fork*you***. "You" is the point.
- The mark is 24 px or more (else the favicon), with a quarter of its width clear around it. Don't
  recolour, outline, rotate past a slight tilt, or put it on a busy image.

## Colour

Tokens and what they're for. Their light and dark values live in `apps/web/src/app/globals.css`
(`:root` and `[data-theme="dark"]`), the one source.

| Token                                                             | Role                                                                                                                                                                                              |
| ----------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `bg`, `surface`, `surface-2`                                      | Page; cards; wells                                                                                                                                                                                |
| `border`, `field`                                                 | Hairlines; borders of inputs, selects and switches (3:1 against the page, as inputs need)                                                                                                         |
| `fg`, `muted`                                                     | Text                                                                                                                                                                                              |
| `accent`, `accent-fg`, `accent-hover`                             | **You and your time** (links, primary buttons, your row, the clock); text on it; primary buttons under the pointer                                                                                |
| `accent-soft`                                                     | Cyan tint: accent tags, the chosen nav section                                                                                                                                                    |
| `win`, `win-fg`, `win-deep`                                       | **Wins** (streaks, bests, medals, friends), always a fill with `win-fg` text on it; the deep end of the Ember share-card gradient (same in both themes)                                           |
| `win-text`, `win-soft`                                            | Amber as text, where it has to be; amber tint behind content (new API key callout, badges' Next panel)                                                                                            |
| `led`, `led-fg`, `led-accent`, `led-off`, `led-raised`            | Scoreboard panels (`led-matrix`), dark in both themes; on them: text; cyan (chosen tab, focus rings, the heatmap's Afternoon); unlit lights and heatmap cells; raised tiles (same in both themes) |
| `led-line`, `led-muted`, `led-online`, `led-night`, `led-evening` | On LED panels: tile borders; secondary text; the "coding now" dot; the heatmap's Night and Evening bands (Morning is `win`) (same in both themes)                                                 |
| `danger`, `danger-fg`, `danger-hover`                             | Destructive actions and errors only: a fill with `danger-fg` text; danger buttons under the pointer                                                                                               |
| `danger-text`, `danger-soft`                                      | Danger as text and outlines (also on `danger-soft`); behind error notices and the delete-account box                                                                                              |
| `online`                                                          | The "coding now" dot, and nothing else                                                                                                                                                            |
| `medal-silver`, `medal-bronze`, `sticker-edge`                    | Ranks 2 and 3 (rank 1 is `win`); stickers' white die-cut edge (same in both themes)                                                                                                               |

Every text colour meets 4.5:1 against its surfaces: hence the darker light-mode cyan (`#22d3ee` is
for dark mode, the mark and glows), `danger-text` and `win-text`. Don't add colours: a new one needs
a token and a row here first. The one exception is the landing page's editor mock, in VS Code's
Dark+ colours to look real, scoped to `.vsc` in `globals.css`.

## Type

| Role            | Font                    | Tailwind            | Rules                                                                                               |
| --------------- | ----------------------- | ------------------- | --------------------------------------------------------------------------------------------------- |
| Reading         | Geist                   | `font-sans`         | Body, labels, buttons, everything not below                                                         |
| Code, commands  | Geist Mono              | `font-mono`         | Install commands, keys, technical values                                                            |
| Headlines       | Bricolage Grotesque 800 | `font-display`      | Page and section headings, tracking `-0.04em`                                                       |
| One accent word | Instrument Serif italic | `font-serif italic` | At most one word per heading, in the accent colour, so headings stay calm: "Every minute _counts._" |
| Scoreboard      | Geist Pixel             | `font-pixel`        | Ranks, times and labels on a dark LED panel only. 14 px or larger: smaller, the pixels blur         |
| Big figures     | Bricolage Grotesque 700 | `font-display`      | Numbers on light surfaces (your rank, today's time, a streak), with `tabular-nums`                  |

All self-hosted with `next/font`, so the browser never calls Google. The pixel face looks like a
gimmick on a white card. Columns of times use `tabular-nums` so digits line up.

## Motifs

- **The scoreboard.** Rankings and live figures sit on a dark LED panel (`led-matrix`) with pixel
  numbers, glowing cyan for you (`glow-accent`), amber for wins (`glow-win`). Dark in light mode too
  (a scoreboard is lit, not printed), with a hairline `border` to edge it on the dark page.
- **Stickers.** Anything you _earn_ or that represents ForkYou (badges, the streak flame, Ember) is
  a die-cut sticker: white edge, ink outlines, flat fills, `sticker` for the shadow; ordinary UI
  isn't. **The progress underline**: one headline word on a partly filled bar, once a page at most.
- **The streak flame** ([`streak-flame.svg`](../apps/web/public/brand/streak-flame.svg)) is the
  logo's flame, amber outside and cyan inside, on streaks only, so a streak never looks like the
  mark. Its grey `streak-flame-ghost.svg` marks your record run's days still ahead on the track.
- **Language logos** are Devicon's official ones (MIT), never redrawn or recoloured: the top four,
  then "+3". Mostly black ones (Rust, Markdown) are inverted on dark surfaces. A language without a
  fitting logo (SQL's are all vendors') gets a neutral `<>`. Adding one:
  [development.md](development.md#language-logos).

## Pages

- **Specific, not generic.** A section that could be any product's (three look-alike icon cards,
  eyebrow + heading + three cards everywhere) isn't ForkYou yet. Use stickers, LED panels and Ember
  where they earn their place, a plain dense table for facts, and don't overdo either.
- **Show, don't explain.** A preview shows the result live (the chip with its dot and logo, changing
  with the switches), not a sentence about it.
- **Say each thing once.** **Nothing is "soon"**: ForkYou launches when everything is built.
- **Inspired, never copied.** Take principles, never another product's fonts, motifs or motion.
- **Every width.** Phones get their own layout; tap targets 44 px+ (a small control takes the
  `tap` utility, an invisible 44 px hit area that moves nothing); names and numbers keep room.

## The board

- **One list, no podium.** Every rank is a row with style and badges; 1 to 3 get a medal (`win`,
  `medal-silver`, `medal-bronze`). All 100 load at once, so browser search finds anyone and screen
  readers know the length.
- **Your row is unmistakable** in any style: a cyan ring and glow, a "YOU" tag on its top edge,
  Ember peeking over the corner. Every other style must stay distinguishable from it.
- **A row is one link**: the name's link covers it, so the focus ring goes round the row and nothing
  else in it is a control. Copies (previews, profiles) never link.
- **A display name never shows alone**: rows put a small muted `@username` after it, profiles put
  it under the heading. When a row is tight the name shortens before the username, and `<bdi>`
  keeps a right-to-left name from swapping places with it.
- **Columns follow the board's width** (container queries): a narrow row drops badges and language
  before squeezing the name. The time never wraps.
- **Movement is never red.** After the name, in the pixel font: amber "▲2", muted "▼1" (dropping
  isn't failing), amber "NEW" for someone with no time back then, nothing if unchanged. Styled rows
  use their rank colour, since amber vanishes on Gold. Screen readers hear "Up 2 places since
  yesterday". The 24-hour board compares with an hour ago, the others with yesterday. Passing
  someone is named once, by Ember beside your spot ("You passed demo. You're #2 this week.").
- **Your spot** is a light card: rank, time, then progress bars to your real neighbours ("Pass tove
  for #11, 1h 18m to go"). The friends board has no top-10 goals, meaningless among five people.
- **Only what's theirs to show.** A profile shows what [ADR 0030](adr/0030-profiles-and-friends.md)
  makes public, once. Its streak is a number on a track to the next ten (so a short one doesn't look
  like it fell short), with no record or dates: which days someone coded stays theirs.

## Charts

No legend: look at a mark or click it. All stats use them (landing: read-only, a made-up week).

- **Day by day**: a row per day, each LED light 30 minutes, the time at the end; today cyan, best
  day amber. Over a year, a row per month, each light 10 hours. Seven full rows a page on one scale,
  so the panel never changes height and pages compare.
- **When you code**: 7 rows by 24 hours under Night, Morning, Afternoon and Evening bands. A square
  is brighter the closer it is to a full hour (over 30 days or a year, a full hour _every week_, as
  the legend says). Clicking it, or the arrow keys, shows the day, hour and real total.
- **Streak**: flames from day 1 to today, then your record as a striped ghost run ending in a
  "Record: 19 days" pill, out to the first round ten at least five days past it, so there's room to
  race. Past 30 days a flame stands for 2, 5, 10 or more days, keeping the track about 30 wide.

## Badges and row styles

Rules: [ADR 0026](adr/0026-badges-rows-and-time-zone.md). Art: `badge-<id>[-2|-3].svg`.

- **The ladder reads at a glance.** Streak badges grow in shape and size. A tiered badge keeps one
  design on a growing mount: I is the pin alone, II a silver star with sparkles, III a gold seal
  with laurels and a glow, so a gold seal always means the hardest tier.
- **Tier I is drawn at ¾ size** (72 px beside 96 px; a 120 box against II and III's 160), so the pin
  keeps its size as the mount grows. Each has a count tag; the web adds Anniversary's ("2Y").
- **On a shelf**, unearned badges are greyed with progress ("12 of 30"). Stickers lean a little,
  never two neighbours the same way, and grow under the pointer.

**Row styles:** Plain is the default; Neon, Ember, Night, Pixel and Gold are `row-<id>` utilities in `globals.css`
for background, edge, glow and text; Ember adds a flame, Night a moon (the only Night indigo), Pixel
the pixel font. On your row the style replaces the cyan tint; ring, tag and Ember stay.

## Share cards

- **Four parts**, top to bottom ([ADR 0010](adr/0010-share-cards.md) has the presets): mark and
  wordmark (avatar and `@username` unless off); label, big figure, one line; the card's detail; the
  footer, "Track yours at **forkyou.dev**" with Ember, never cropped or covered (detail gives way).
- **Styles.** _Scoreboard_ is the LED panel, pixel figures glowing cyan (amber for streaks and
  longest days). _Daylight_ is `bg` with `accent` figures; _Ember_ a `win` to `win-deep` gradient
  with `fg` text; both use Bricolage with `tabular-nums`, as light surfaces do.
- **A light is 30 minutes, as on the profile**, and the best day is amber. A card row is always 16
  lights (8 hours), unlike the profile's rows, which grow with the busiest day. **Ember sits in the
  footer**, never over a number: shades for a week or rank, party otherwise.
- `next/og` has no CSS variables or image filters, so `ShareCard` writes the colours out (keep them
  in step with the tokens), and dark language logos sit on a light tile on Scoreboard, not inverted.

## Dialogs

For what needs full attention for a moment: confirming what can't be undone (name it in the button:
"Revoke key") or an editor ("Customise your row"). A list you come back to gets a page instead
(Friends). A surface card on a dimmed page, title and close button
in view while it scrolls. Focus stays inside, Escape closes it, focus returns to what opened it.

## Toasts

A quiet confirmation that leaves by itself: an ink pill (`bg-fg`, `text-bg`) at the bottom that pops
up once, stays while pointer or focus is on it, and has a dismiss button. Screen readers hear it
without losing their place. Never anything you must act on (use a `Notice` or dialog); an optional
link to where the thing waits is fine ("View", on a friend request). Today: a badge
earned, friend requests sent and accepted, all in the one `ToastArea`, so two stack.

## Ember, the mascot

A chubby warm flame with a face (working name), reacting to you and what you look at; on the website
only (the extension shows just a clock and today's time).

- **She talks** in a bubble after a brief "…", only from your real numbers ("1h 18m to pass tove"),
  or not at all. Click for more; on a chart she comments on what you click.
- **She's alive**: breathing, hopping as she speaks; under reduced motion only her text changes.
  She's in the dashboard header, your board row, beside your spot and at today on the streak track.
- **Moods** (`apps/web/public/brand/ember-<mood>.svg`): `happy` by default (sign-in, the dashboard
  header), `focus` while you code, `party` for a streak day or badge, `shades` for a personal best
  or top-10 week, `sleep` for empty states, `sad` when a streak ends or a block stands between you (gentle, never shaming).

## Voice

Plain and calm, with a wink when you win. Short sentences, real numbers, no hype.

- Streak: "Five days in a row. Keep it going tomorrow."
- Rank: "You passed linus. You're #11 this week."
- Empty: "Nothing on the board yet. Open a file and start working."
- Error: "This API key was revoked. Create a new one in Settings."
- Ember, after a break: "Quiet for two minutes, so I closed the session at your last keystroke."
- Never guilt over a broken streak or slow week, or compare anyone to a named person off the board.

## Light and dark

**Light is the default**, whatever the OS says. Dark is chosen with the header's toggle, kept in a
first-party `fy_theme` cookie so the server renders it with no flash. It spreads in a circle from
the toggle (View Transitions API); instant under reduced motion or without view transitions.

## Motion

Motion is feedback, not decoration: a number ticking up, a ring filling, a sticker popping when
earned. Buttons lift a pixel on hover and press on click; linked cards lift 2 px; stickers grow
under the pointer. Under a second (except a same-page link's glide, which the browser paces by
distance), no fade-in on scroll, all off under `prefers-reduced-motion`.
Slow ambient loops are allowed (Ember breathing, the live ticker, floating hero stickers, today's
flickering streak flame, a `Skeleton`'s pulse) and stop then too. Animate `transform`, `opacity`,
colour and `clip-path` (the theme toggle's circle reveal: it clips what's drawn and moves nothing),
never width, height or margin: they make the page jump. The hero's stickers have one fixed
arrangement either side of its free space: mixed sizes, tilted opposite their neighbours, never
covering the headline, buttons or a number, never cut off by the window (so only from 1280 px).
Under the pointer they pop and tilt towards it; under reduced motion they only grow a little.

## Regenerating the PNGs

The Marketplace and social sites don't take SVG, so after changing the logo, re-render the PNGs
(`extensions/vscode/media/icon.png` 256×256 transparent, `apps/web/src/app/apple-icon.png` 180×180
on `#0c1116`, `apps/web/src/app/opengraph-image.png` 1200×630) with headless Chrome (set
`CHROME=/path/to/chrome` if not found; the social image's fonts need a network):

```bash
bash apps/web/scripts/render-brand-pngs.sh
```
