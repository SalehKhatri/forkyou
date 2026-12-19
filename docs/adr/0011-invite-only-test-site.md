# 0011: An invite-only test site before launch

**Status:** accepted · **Date:** 2026-12-03 · **Area:** launch

## Context

Before launch, real people should use ForkYou for a while and tell us what breaks. That raises
three questions: where they test, how they get in, and what happens to their data at launch.

Testing on production as a closed beta would keep testers' streaks and history. But it also means
launch day starts with weeks of test data on the leaderboard, including whatever testers did to try
to break it. We'd rather launch from zero, with everyone starting level.

## Decision

- **A separate test site, `beta.forkyou.dev`.** It runs the same code from `main` as production,
  with its own API, its own Postgres database and its own GitHub OAuth app. Nothing is shared with
  production, so production launches empty.
- **Invite only, and each invite belongs to one person.** An admin invites a GitHub user by
  username. The API looks up that account's numeric GitHub id, which never changes even if the user
  is renamed, and stores the invite against it. The invite link (`beta.forkyou.dev/invite/<code>`)
  only works when the person signing in through it is that GitHub account. Anyone else, including
  someone the link was forwarded to, sees "This invite is for someone else." Codes are stored as
  SHA-256 hashes like API keys, can be used once, and expire after 14 days if unused.
- **Signed in isn't the same as let in.** On the test site, an account without an accepted invite
  can sign in but can't create API keys, and every other endpoint answers `403 not_invited`. So
  nothing is tracked and nobody appears on the leaderboard without an invite. Super admins (from
  `SUPER_ADMIN_GITHUB_IDS`) are always let in.
- **Admins and up send invites.** This adds one capability, `invite`, held by `admin` and above, to
  the fixed list in `src/lib/staff.ts`. Moderators can't invite. Sending or revoking an invite
  writes an `admin_actions` row like every other staff action (ADR 0009).
- **Invite-only is a setting, on for the test site only.** An env var, `INVITE_ONLY` (default
  `false`), turns the gate on, so production runs the same code with the gate off. Launch doesn't
  need a code change.
- **The test site says what it is.** A banner on every page reads "Test site. Your data here is
  deleted after launch." Pages are `noindex`. Testers point the extension at it by setting
  `forkyou.apiUrl` to `https://beta.forkyou.dev/api`, and set it back (or clear it) at launch.
- **Its data is deleted after launch.** Testers can download their data (_Settings → Your data_) up
  to 30 days after launch. Then the test site's database is deleted and the site is turned off.
  Production never imports it.

## Consequences

- Two environments to run before launch: a second API container, database and OAuth app, and a
  `beta` GitHub environment next to `production`. `docs/deployment.md` describes both.
- New API surface: an `invites` table (code hash, GitHub id, who sent it, expiry, when used), a
  nullable "let in" timestamp on `users`, the invite endpoints, and the `403 not_invited` error.
  All of it is additive. It ships with `docs/api.md` and `docs/data-model.md`.
- A new staff capability needs this ADR because ADR 0009 keeps capabilities fixed. The roles
  themselves don't change.
- The extension needs a clear message when the API answers `not_invited`, and the
  `forkyou.apiUrl` description has to mention the test site, not only local development.
- Testers lose their test history at launch, by design. The invite page and the banner say so up
  front, so it's never a surprise.
- Feedback goes to GitHub issues with a `beta` label, using the existing issue templates. Nothing
  new is collected.
