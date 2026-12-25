# 0028: Profiles and friends: who sees what

**Status:** accepted · **Date:** 2026-12-25 · **Area:** profiles · Replaces ADR 0027: friends see
"not available" for a friend staff hid, instead of a 404 (decisions 6, 7 and 13), and friends get
their own page (decision 16). [ADR 0024](0024-moderation-and-staff.md)'s "hidden looks unknown"
now holds for everyone but those friends.

## Context

A person on ForkYou is a row on the board. A profile page gives that row somewhere to lead, and
gives friends somewhere to land. Friends let the people you know rank you, since most people never
reach the public top 100. Both change what's public, which the landing page and
`docs/extensions.md` → Privacy promise in public. These decisions set exactly what the public, a
friend and only you can see. "Invites" means the invite-only test site
([ADR 0011](0011-invite-only-test-site.md)); this feature says **friend requests** and **friend
links**, in code, docs and the UI.

## Decisions

1. **Everyone has a page at `/u/<username>`, from a public endpoint.** `GET /v1/users/:username`
   needs no sign-in and is cached briefly, with a bound on how many answers are kept. Usernames
   match in any case. Every row on the public board links to it (`hasProfile`).
2. **A profile shows only what's already public, plus the current streak.** Username, avatar;
   rank, time and rank movement on each board where they're in the top 100, and this week's time
   and top language either way (ranks come from the boards, so they never disagree); "coding now"
   and its language if their switches allow; badges and board row as
   [ADR 0026](0026-badges-rows-and-time-zone.md) decides (moment badges only while shown).
3. **The streak is a number of days, counted in the owner's saved time zone.** Never which days or
   how long. The owner's zone (UTC until it's known), not the viewer's, so everyone sees the same
   number. The zone itself is never shown.
4. **Some things are never on a profile, for anyone but you.** Projects, the day-by-day chart, the
   hourly heatmap, lines changed, editors, the name or email from GitHub, and anything about API
   keys. Friends don't see them either; staff see some for review
   ([ADR 0024](0024-moderation-and-staff.md)).
5. **"Public profile" (Settings → Privacy, on by default) switches it off.** Off, everyone but
   your friends sees a private page: avatar, username, "private" and Add friend (a sign-in prompt
   when signed out). No ranks, time, streak, badges, row or "coding now". You stay on the board:
   hiding from it is a moderation action, not a privacy setting.
6. **The API keeps the full profile and the private page apart.** `GET /v1/users/:username`
   answers 404 for a switched-off profile, except to a friend. `GET /v1/users/:username/private`
   answers `{ username, avatarUrl }` for one, 404 otherwise, except as decision 13 says for a
   staff-hidden account's friends. The web asks for it after a 404. Both
   answer someone the owner blocked as decision 11 says. A signed-out answer is the same for
   everyone and cached like a public profile; a signed-in one depends on blocks, so it's sent
   `private, no-store`.
7. **A staff-hidden account looks exactly like an unknown name, except to its friends.** It
   answers like a username that doesn't exist everywhere: profile, private page and every friend
   endpoint, also to someone it blocked. Only a switched-off profile's existence, a block (decision
   11) and, to its friends, that it isn't available (decision 13) may be revealed. Tests use
   `expectSameAnswer`.
8. **Profiles aren't indexed, and renames don't redirect.** Pages and the API answer carry
   `noindex`, so searching a name doesn't find someone's hours; sharing a link works. A renamed
   account's old `/u/` URL stops working.
9. **Friendship is mutual.** One asks, the other accepts; until then neither sees anything a
   stranger can't. If both ask, the second request accepts the first.
10. **You ask from a profile or with a friend link.** "Add friend" on `/u/<username>`, switched off
    or not, or a link you paste anywhere. At most one link each, stored as a SHA-256 hash; you can
    replace it (the old one stops working) or turn it off. Signed out, it signs you in and comes
    back. It never gets anyone past the invite-only site.
11. **Declining and removing are quiet; a block shows to the person blocked.** A declined request
    disappears for both, and the asker may ask again. Either side removes a friend at once.
    Blocking ends any friendship or request and stops requests by name or link. Someone you blocked
    still sees you on the boards like everyone does, but your profile shows them only your avatar,
    name and "<you> has blocked you": no ranks, time, streak, badges or row. Their requests, by name
    or link, answer `403 blocked_you`, and your link's page says the same. Your own block is yours
    to see, and never hides them from you. You can unblock.
12. **A friend sees the friends board and your profile even when it's switched off.** The friends
    board ranks you and your friends in each window (24 hours, 7 days, 30 days) by time, with top
    language, top 100 or not, using the public board's rules and tie-break. Never more than a
    public profile holds. The switches ("online", "coding in", moment badges) apply to friends as
    to everyone.
13. **Staff-hidden accounts are left off friends boards, and say "not available" to friends.**
    Their friends still list them, with no time or rank. To an accepted friend (not a pending
    request), `GET /v1/users/:username/private` answers `{ username, avatarUrl, unavailable: true }`,
    built outside the shared cache and sent `private, no-store`, and the page says only that the
    profile isn't available right now: no ranks, time, streak, badges or row, and nothing about why.
    It keeps Remove and Block, as decision 16 offers on a friend's profile. Everyone else, signed
    out or not a friend, still gets the unknown-name answer. Their own friends board still shows
    their friends and themselves.
14. **No cap on friends or pending requests; a daily limit on sending.** `FRIEND_REQUESTS_PER_DAY`
    (20, a UTC day) counts requests sent, not friends.
15. **Requests and acceptances arrive live, on the site only.** Server-Sent Events
    (`GET /v1/me/events`, session only) woken by Postgres `LISTEN/NOTIFY` in the same transaction,
    so several API servers need no broker. Open only while the tab is visible, at most
    `MAX_EVENT_STREAMS_PER_USER` per user; a catch-up call covers what was missed. Events carry only
    who (username, avatar). Each acceptance shows once. No email notifications without their own
    opt-in ADR.
16. **Your friends and requests have their own page; Settings keeps the link and blocks.**
    `/friends` lists them, to accept, decline, cancel, remove or block; the profile's "N friends" and
    the account menu's Friends lead there, and a friend's profile offers Remove and Block too. The
    page and Settings use `FriendGroups`.
17. **Friend endpoints are session-only; the public profile is the same for everyone signed out.**
    API keys can't read or change friends. A friend's view of a switched-off profile, and any
    signed-in answer, is built outside the shared cache and sent `private, no-store`; how you're
    connected comes from a separate endpoint (`/v1/friends/status/:username`, `blocked_you` when
    they blocked you).
18. **Data: `friendships` holds each pair once, plus `friend_blocks` and a link hash on `users`.**
    Each pair is stored in a fixed order with who asked, `pending` or `accepted`, when, and whether
    the asker saw the acceptance. Deleting an account deletes its rows. The export lists friends,
    requests and blocks.

## Why

- **Nothing widens the old promise quietly.** Everything on a profile was already on the board,
  except the streak, which streak badges half-reveal anyway. The landing page's "Who sees what",
  `docs/extensions.md` → Privacy and the export say so, and change with the code.
- **The private page costs one secret: that the account exists.** The board already shows
  username and avatar, and people with the switch off still want to be added; a 404 left them
  reachable only by link. What the switch protects is their numbers, badges and row. Opening
  requests by name to them invites spam, which the daily limit, quiet declines and blocks answer;
  if they don't, staff tooling needs its own decision.
- **A block shows, as on most social sites.** The blocked person sees the name on the board
  anyway, so a profile that answered only them with "no such account" hid nothing and confused
  them; ADR 0025 kept it secret, and this replaces that. What a block protects is the profile's
  numbers and the friend requests, so those are what it stops.
- **Moderation must never leak to strangers.** Hidden accounts can't be trusted on any board, and
  answering like an unknown name means nobody outside learns someone was moderated. Their friends
  are different: the hidden friend is still in their list, so a 404 on someone they know exists
  already told them something had happened, and read as a broken link. "Not available right now"
  is plainer about the same thing. It does mean "hidden by staff", since nothing else produces it,
  and it never says why. ADR 0027 answered them with a 404, and this replaces that.
- **SSE over polling or WebSockets.** A 5-second poll costs per open tab (about 400 queries a second
  at 1,000 tabs), almost all "nothing new". WebSockets can't pass the web's `/api` rewrite and would
  need CORS and a separate token. Events only flow one way. The cost is long-lived connections,
  capped per user; streams send `no-transform` so the rewrite doesn't buffer them, and an idle one
  uses memory only. The same stream can carry later live events.
- **The friends board isn't cached globally.** It's per user, computed from the rollup
  ([ADR 0023](0023-data-and-speed.md)). Thousands of friends make a bigger query; a cap or cache
  waits for a measured need (`docs/performance.md`).
- **A Friends page, not a dialog on the profile.** Reaching friends from any page went through
  your profile and away from where you were; a page has room for the list, requests and link, and
  is somewhere to come back to. Settings keeps what you set once.
- **No redirects on renames:** usernames come from GitHub and we keep no history of old ones. The
  cost is broken old links.
