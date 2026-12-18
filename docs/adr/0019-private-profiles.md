# 0019: A switched-off profile shows a private page, not a 404

**Status:** accepted · **Date:** 2026-12-18 · Supersedes the "switched off answers like an unknown
name" part of [ADR 0012](0012-public-profiles.md), and builds on [ADR 0017](0017-friends.md)

## Context

ADR 0012 made a switched-off profile answer exactly like a username that doesn't exist, so nobody
could tell the account was there. Friends (ADR 0017) made that a dead end: you find people on the
board or by name, but a switched-off profile gives you nowhere to press Add friend. Only a friend
link, which its owner has to send you, can reach them. The board already shows these people by name,
so the account's existence is public for anyone ranked. What the switch really protects is their
numbers, badges and row on a page of their own.

## Decision

- **A switched-off profile shows a private page to everyone**, signed in or not: the avatar, the
  username, "This profile is private" and Add friend (a sign-in prompt when signed out). Nothing
  else: no ranks, time, streak, badges, row, "coding now", or the name from GitHub.
- **Anyone can tell the account exists.** That's the cost, accepted because the username and avatar
  are already public on the board, and people with the switch off still want to be added.
- **Accounts hidden by staff (ADR 0007) still answer exactly like an unknown name**, everywhere: the
  profile, the private page, and every friend endpoint. Nothing ever hints that someone was
  moderated.
- **The API keeps the full profile and the private page apart.** `GET /v1/users/:username` still
  answers 404 for a switched-off profile (except to friends, ADR 0017). A new
  `GET /v1/users/:username/private` answers `{ username, avatarUrl }` for one, and 404 for anyone
  else. The web asks for it only after a 404, and a web app older than the API keeps working.
- **Asking by name reaches a switched-off profile.** Requests and blocks by username treat it like a
  public one; only a staff-hidden account answers like an unknown name. The daily request limit,
  quiet declines and blocks (ADR 0017) cover the spam this opens.
- **Blocks show nothing.** Someone you blocked sees the same private page as everyone else, and a
  request from them is refused as quietly as before.
- **Board rows link to it.** `hasProfile` becomes true for every row on the public board, since every
  one leads somewhere, once the web shows the private page.

## Consequences

- AGENTS.md's rule that an endpoint never reveals whether an account exists now excepts a
  switched-off profile; a staff-hidden one is still never revealed. Tests compare a staff-hidden
  account with an unknown name, and no longer a switched-off one.
- The public promises change in the same release: the landing page's "Who sees what" table and
  `docs/extensions.md` → Privacy say a switched-off profile shows your avatar and username, and
  Settings → Privacy shows the private page in its preview.
- The private page is the same for everyone, so it's cached like a public profile.
- Everything else in ADR 0012 stands: profiles aren't indexed, and the name from GitHub is never
  shown.
