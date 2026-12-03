# 0010: Shareable stat cards, as images only

**Status:** accepted · **Date:** 2026-12-03

## Context

People want to post their coding time: a good week, a long streak, a rank. Every post that does is
also how other developers find ForkYou. Today the only way to share is a screenshot, which is
cropped, has no link and looks different every time.

"Wrapped" was cut from 2.0 to keep the core small (see _What's deliberately not here_ in
[`docs/architecture.md`](../architecture.md)). A share card is smaller than that: one image of
numbers the user can already see on their own profile, with no yearly recap and no story to click
through. It still needs three decisions: what a card may show, whether sharing creates a public
link, and how the image is made.

## Decision

- **Images, not links.** A card is a PNG made when the signed-in user asks for it and returned to
  them. It isn't stored, and no public page or URL is created, so there's nothing to unpublish or
  keep private later. Where the image goes is the user's choice.
- **Fixed presets, chosen from a dialog.** Four cards: _This week_ (time over the last 7 days, rank,
  each day, streak, top languages), _Rank_, _Streak_ and _Longest day_. Three sizes: square
  1080 × 1080, story 1080 × 1920 and wide 1200 × 630. Three styles: Scoreboard, Daylight and Ember.
  Users can't type text or pick colours onto the image. The caption they post is separate text.
  Presets keep every card on-brand and readable at phone size, and keep the work bounded.
- **Every card carries `forkyou.dev`**, in the footer, in every size and style.
- **Only the user's own numbers, from endpoints that exist.** Cards read `GET /v1/me/stats` and
  `GET /v1/leaderboard`, so the API and the wire contract don't change. A card never shows project
  names, and never another person: on the _Rank_ card the rows around yours are blank bars. The
  _Rank_ card is offered only while the user is on the board (the top 100, and not hidden by
  staff). Name and picture are on by default and can be switched off per card.
- **Rendered on the server with `next/og`**, which is built into Next.js (Satori to SVG, resvg to
  PNG), in a route of the web app that forwards the user's session cookie like every other server
  fetch. We considered:
  - **Capturing the page in the browser** (`html-to-image`, `modern-screenshot`). The PNG would
    match the on-page preview exactly, but output varies by browser (Safari is known to miss fonts
    on the first capture), GitHub avatars need CORS, and phones do the work. It would also be a new
    dependency.
  - **Headless Chrome on the server** (Playwright). It handles any CSS, but means shipping a browser
    with the web app, slow cold starts and a much larger deployment.

  `next/og` gives the same image on every device without a new dependency. In return, cards must be
  laid out with the flexbox subset Satori supports (no CSS grid or container units), and the fonts
  must be loaded from TTF, OTF or WOFF files bundled with the web app rather than through
  `next/font`. All five brand fonts are under the SIL Open Font License, which allows that.

- **Sharing uses the platform.** _Download PNG_; _Copy image_ (Clipboard API); _Share…_ (Web Share
  API with a file, where the browser supports it, which covers Instagram and TikTok on phones); and
  links that open X, LinkedIn and Bluesky with the caption filled in. Those three can't receive an
  image through a link, so the user attaches the downloaded file.

## Consequences

- No new data is collected or exposed, so the privacy section of `docs/extensions.md` doesn't
  change. If share links are ever wanted, they would put a snapshot of someone's numbers on a public
  page and need their own ADR.
- This is not Wrapped. A yearly recap, a sequence of slides or a seasonal campaign still needs an
  ADR of its own.
- Each download costs a render on the web server. Measure it before adding a cache. If it's needed,
  cache per user, card, size, style and day, and record the numbers in `docs/performance.md`.
- The card layouts and the three styles become part of the brand and are documented in
  `docs/brand.md` with the first card that ships. Scoreboard is a dark LED panel, so it's the only
  style that uses the pixel font.
- The on-page preview and the PNG are two renderings of one design. Tests check that every card
  renders at every size, and that a card never includes project names.
