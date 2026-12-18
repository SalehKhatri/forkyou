# 0017: Friends

**Status:** accepted, partly superseded by [ADR 0018](0018-friends-on-your-profile.md) ·
**Date:** 2026-12-17 · Builds on [ADR 0012](0012-public-profiles.md) and
[ADR 0007](0007-leaderboard-moderation.md)

## Context

The public board is the top 100 of everyone. Most people will never be on it, and the people they
want to beat are a handful they know. #41 asks for a friends board: an **Everyone / Friends** toggle
on the leaderboard that ranks you among the people you've connected with ("2nd of 5, 1h 18m behind
ada"). The landing page already promises it: "Invite people to a board of your own. Mutual, so
nobody's on it without saying yes."

Public profiles (ADR 0012) give friends somewhere to land: looking someone up, or following a link
they sent, ends on `/u/<username>`.

Four things need deciding:

- **How two people connect,** and how that stays mutual.
- **What a friend sees** that the public doesn't.
- **How it interacts with moderation** (ADR 0007) and the privacy switches.
- **How to stop it being used for spam,** since there's no cap on friends.

"Invites" already means something else here: the invite-only test site (ADR 0011). This feature
says **friend requests** and **friend links**, so the two never get confused in code, docs or the UI.

## Decision

### Connecting

- **A friendship is mutual.** One person asks, the other accepts. Until then, neither is on the
  other's board, and neither sees anything a stranger can't.
- **Two ways to ask:**
  - **"Add friend" on someone's profile** (`/u/<username>`) sends them a request.
  - **A friend link** you can paste anywhere (a chat, a Discord). Opening it signed in shows the
    link's owner and a button to send them a request; signed out, you sign in with GitHub first and
    come back to it. Each person has at most one link. You can make a new one, which stops the old
    one working, or turn it off. The link carries a random token; the API stores only its SHA-256
    hash, like every other token (`src/lib/crypto.ts`). A friend link never gets anyone past the
    invite-only test site (ADR 0011).
- **Requests wait for the other person.** They see incoming requests, and accept or decline them
  (see Notifications).
- **Declining is quiet.** The request disappears for both people; the person who asked isn't told
  it was declined. They can ask again later.
- **Blocking ends it.** Blocking someone removes any friendship or request between you, and stops
  them sending you requests (from your profile or your link). They aren't told. You can unblock.
- **Removing a friend** is immediate, from either side, and quiet.
- **If both people ask each other,** the second request accepts the first.

### Notifications

Both events show on the site, and nowhere else for now:

- **A request for you:** a count of incoming requests on the account menu, and the requests
  themselves in Settings → Friends, where you accept or decline them.
- **Your request accepted:** a one-time line the next time you open ForkYou ("ada accepted your
  friend request"), and the new friend on your friends board. Each accepted request is marked seen
  once it's shown, so the line appears once.

**Both arrive live, within a second, while ForkYou is open: Server-Sent Events woken by Postgres
`LISTEN/NOTIFY`.**

- The web opens one stream (`GET /v1/me/events`, cookie only) while the tab is visible, and closes
  it when the tab is hidden. When the tab comes back, one count query catches up anything missed
  while it was closed.
- Sending or accepting a request runs `NOTIFY` in the same transaction. Each API server holds one
  listening Postgres connection and passes the event to that user's open streams. Several API
  servers work without a message broker, so ADR 0003 holds.
- An open stream is an idle connection: memory, no CPU and no database work until something
  happens. The session is checked once, when it opens. A short comment every ~25 s keeps proxies
  from closing it. If a proxy closes it anyway, the browser reconnects by itself and catches up, so
  the worst case is a reconnect every 30–60 s per tab, with events still delivered at once.
- Events are small and carry no private data: what happened and who (a username), never anything a
  public profile doesn't hold.
- **To check before launch:** browsers reach the API only through the web's `/api` rewrite on
  Vercel. If that rewrite buffers the stream instead of passing each event on, the fallback is a
  poll while the tab is visible, slower and less live, until the stream can bypass it. Test it as
  soon as the API has a host (#63), and measure open streams, memory per stream and delivery time
  with the load-test data (`docs/performance.md`).

Considered and left out:

- **Polling every few seconds:** its cost grows with open tabs, not with requests. At 1,000 open
  tabs a 5-second poll is about 200 requests and 400 queries a second, nearly twice the busiest load
  test so far, and almost every answer is "nothing new".
- **WebSockets:** about the same cost as SSE, but Vercel's rewrite can't carry them and the session
  cookie lives on the web's domain, so the browser would need a direct connection to the API, a CORS
  exception (AGENTS.md: no CORS) and a separate token. Notifications only flow one way, so SSE is
  enough.

The same stream can later carry other live events (a friend starting to code, someone passing you)
without a new transport.

ForkYou keeps no email address today, and the landing page promises it never sees your GitHub email.
Email notifications would change that, so they're a separate, opt-in decision with their own ADR,
not part of this one.

### What a friend sees

On top of what's public, a friend sees:

- **The friends board.** For each of the three windows (24 hours, 7 days, 30 days), you and your
  friends ranked by time, with each person's time and top language, whether or not they're in the
  public top 100. It uses the public board's rules (`docs/tracking.md`) and its tie-break, so a
  friend's time is the same number on both. The online dot shows only for people who show their
  presence, and "coding in" only if they show their language, as everywhere else.
- **Their full profile, even if they've switched it off.** Signed in as a friend, `/u/<username>`
  shows the whole public profile (ADR 0012) when "Public profile" is off. Off still means off for
  everyone else.

A friend never sees more than a public profile holds. Projects, the day-by-day chart, the hourly
heatmap, lines changed, editors, the name or email from GitHub, and anything about API keys stay
"Only you" (and staff's, for review), as promised today.

### Moderation and privacy switches

- **Hidden accounts are left off friends boards.** Staff hide an account (ADR 0007) because its
  numbers can't be trusted, and that's as true on a friends board as on the public one. Its
  friends still see it in their friends list, with no time or rank, and its profile answers 404
  to them as to everyone. The hidden person's own friends board still shows their friends, and
  themselves, so their own view keeps working. Nothing tells their friends why they're missing.
- **The switches keep their meaning.** "Show when I'm online", "Show what I'm coding in" and "Show
  my moment badges" apply to friends exactly as to the public.

### Limits

- **No cap on friends, or on pending requests.**
- **A daily limit on sending requests** (`FRIEND_REQUESTS_PER_DAY` in `packages/shared`, 20 to
  start) stops someone flooding strangers. It's the only limit, and it counts requests sent, not
  friends.

### Where it lives

- **Data:** a `friendships` table holding each pair once (the two user ids in a fixed order), with
  who asked, a status (`pending` or `accepted`), when, and whether the asker has seen the
  acceptance; a `friend_blocks` table (who blocked
  whom); and a nullable friend link hash on `users`. Deleting an account deletes its rows in all
  three.
- **API:** cookie only (`requireAuth("session")`). Editors have no business here, so API keys can't
  read or change friends. All of it is additive:
  - list your friends, incoming and outgoing requests, and your link;
  - send a request by username or by friend link; accept, decline or cancel one;
  - remove a friend; block and unblock;
  - make, replace or turn off your friend link;
  - `GET /v1/leaderboard/friends?range=` for the friends board;
  - `GET /v1/me/events`, the live stream (see Notifications).

  `GET /v1/users/:username` stays public and cached. A friend's view of a switched-off profile is
  answered only when the request carries the friend's session, and it's never stored in the shared
  cache, so a cached response can't leak one person's view to another. How you're connected to
  someone (friends, asked, asked you) comes from a separate cookie endpoint, so the public response
  stays the same for everyone.
- **Web:** the Everyone / Friends toggle on the board, using `Board` and `BoardRow`; "Add friend" on
  `/u/<username>`; a Friends section in Settings for requests, friends, blocks and your link; and
  a page for opening a friend link. How they look is for the designs and `docs/brand.md`.

## Consequences

- **What's public changes,** and the promises have to say so in the same change: the landing page's
  "Who sees what" table gains a Friends column, and `docs/extensions.md` → Privacy says what a
  friend sees (board numbers in every window, and the full profile when it's switched off). The data
  export gains your friends, your requests and your blocks.
- **ADR 0012 changes in one place:** "Off means `/u/<username>` answers 404" becomes "404 to
  everyone but your friends". Everything else in it stands. #140 (a private profile with an "Add
  friend" button instead of 404) builds on this and needs its own ADR, since it changes what
  strangers see.
- **New surface:** three tables (or two and a column), about ten endpoints, their schemas in
  `packages/shared`, `docs/api.md` and `docs/data-model.md`, with tests for every rule above:
  mutual only, quiet decline, blocks, the daily limit, hidden accounts left off, and a switched-off
  profile shown to friends and only to them.
- **The friends board isn't cached globally.** It's per user, so it's computed on request from the
  same rollup the board uses (ADR 0006). With no cap, someone with thousands of friends makes it a
  bigger query; measure it with the load-test data before launch (`docs/performance.md`), and add a
  cap or a cache only if that shows a need (ADR 0003).
- **Live updates add long-lived connections** to the API for the first time. They need the API's
  host and proxies to allow them (#63), a measurement before launch, and an upper bound on open
  streams per user so one account can't hold thousands open.
- **Spam is the main risk** of having no cap. The daily limit, quiet declines and blocks are the
  answer for now; if they aren't enough, staff tooling for it needs its own decision.
- **Movement on the friends board** ("You passed ada") can reuse ADR 0016's recomputed ranks later;
  it isn't part of this decision.
