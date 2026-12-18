# 0018: Your friends and requests live on your profile

**Status:** accepted · **Date:** 2026-12-18 · Supersedes the "requests in Settings → Friends" part
of [ADR 0017](0017-friends.md)

## Context

ADR 0017 put everything about friends in one Settings section: requests for you, requests you sent,
your friends, the people you blocked, and your friend link. Built that way, the people you deal with
most (who asked you, who your friends are) sat several screens down a settings page, next to API
keys and privacy switches. Your friends are part of who you are on ForkYou, so they belong with your
stats on your profile. Blocks and the friend link are set once and rarely touched, which is what
Settings is for.

## Decision

- **Your profile's header says "3 friends"**, with a count beside it when requests are waiting for
  you. It opens a dialog with requests for you, requests you sent and your friends, where you
  accept, decline, cancel, remove or block.
- **Settings → Friends keeps your friend link and the people you blocked**, and points to your
  profile for the rest.
- Both use the same rows (`FriendGroups` in `apps/web/src/components/friends/`), so a request or a
  friend looks and behaves the same wherever it's shown.

## Consequences

- A notification about a request for you (ADR 0017 → Notifications) leads to your profile, not to
  Settings.
- Only the web changes: the API, the wire contract and what anyone can see are as ADR 0017 says.
- Everything else in ADR 0017 stands.
