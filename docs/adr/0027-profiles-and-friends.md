# 0027: Profiles and friends: who sees what

**Status:** accepted · **Date:** 2026-12-21 · **Area:** profiles · Replaces ADR 0025 (which merged
0012, 0017, 0018 and 0019): a block is now shown to the person blocked (decisions 6, 7, 11 and 17)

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
   answers `{ username, avatarUrl }` for one, 404 otherwise. The web asks for it after a 404. Both
   answer someone the owner blocked as decision 11 says. A signed-out answer is the same for
   everyone and cached like a public profile; a signed-in one depends on blocks, so it's sent
   `private, no-store`.
7. **A staff-hidden account looks exactly like an unknown name.** It answers like a username that
   doesn't exist everywhere: profile, private page and every friend endpoint, also to someone it
   blocked. Only a switched-off profile's existence and a block (decision 11) may be revealed.
   Tests use `expectSameAnswer`.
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
13. **Staff-hidden accounts are left off friends boards.** Their friends still list them, with no
    time or rank, and their profile answers 404 to them. Their own friends board still shows their
    friends and themselves. Nothing says why.
14. **No cap on friends or pending requests; a daily limit on sending.** `FRIEND_REQUESTS_PER_DAY`
    (20, a UTC day) counts requests sent, not friends.
15. **Requests and acceptances arrive live, on the site only.** Server-Sent Events
    (`GET /v1/me/events`, session only) woken by Postgres `LISTEN/NOTIFY` in the same transaction,
    so several API servers need no broker. Open only while the tab is visible, at most
    `MAX_EVENT_STREAMS_PER_USER` per user; a catch-up call covers what was missed. Events carry only
    who (username, avatar). Each acceptance shows once. No email notifications without their own
    opt-in ADR.
16. **Your friends and requests live on your profile; Settings keeps the link and blocks.** The
    header's "N friends" opens a dialog to accept, decline, cancel, remove or block; both places use
    `FriendGroups`.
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
- **Moderation must never leak.** Hidden accounts can't be trusted on any board, and answering like
  an unknown name means nobody learns someone was moderated.
- **SSE over polling or WebSockets.** A 5-second poll costs per open tab (about 400 queries a second
  at 1,000 tabs), almost all "nothing new". WebSockets can't pass the web's `/api` rewrite and would
  need CORS and a separate token. Events only flow one way. The cost is long-lived connections,
  capped per user; streams send `no-transform` so the rewrite doesn't buffer them, and an idle one
  uses memory only. The same stream can carry later live events.
- **The friends board isn't cached globally.** It's per user, computed from the rollup
  ([ADR 0023](0023-data-and-speed.md)). Thousands of friends make a bigger query; a cap or cache
  waits for a measured need (`docs/performance.md`).
- **Friends on the profile** put the people you deal with most next to your stats; Settings keeps
  what you set once.
- **No redirects on renames:** usernames come from GitHub and we keep no history of old ones. The
  cost is broken old links.
