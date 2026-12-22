# 0024: Moderation and staff roles

**Status:** accepted · **Date:** 2026-12-19 · **Area:** staff · Merges ADR 0007, ADR 0008, ADR 0009 and ADR 0013

## Context

The server bounds what an account can claim to wall-clock time, but that still allows close to 24
hours a day. Requests can't be restricted to the real extension
([ADR 0022](0022-trusting-clients.md), [tracking.md](../tracking.md) → Cheating), so a script can
top the leaderboard. Some human judgement is needed. One maintainer can't do it all, and wants an
overview of the service and a queue of suspicious accounts without writing SQL. So ForkYou has a
few staff, some trusted less than others, while keeping the attack surface small: few roles, fixed
permissions, nothing self-service.

## Decisions

1. **Staff can hide an account from the public leaderboard; nothing else about it changes.**
   `users.leaderboard_hidden_at` and `leaderboard_hidden_reason` record it. Uploads, stats, the
   dashboard and presence keep working. The board drops hidden accounts before taking the top 100,
   so they don't use up a slot. There is no daily cap on leaderboard time.
2. **To strangers, a hidden account looks exactly like an unknown one.** Its public profile and
   anything else taking its username answer as for no such account, and it leaves friends' boards.
   Its friends still see it in their friends list and can still reach it
   ([ADR 0025](0027-profiles-and-friends.md) D13). The public "online now" list may still show it.
3. **The user always knows they're hidden.** `/v1/me` returns `leaderboardHidden`; the dashboard
   and Settings explain it and how to appeal by email.
4. **The reason is the user's data, never public.** Their data export always includes it
   (`user.leaderboardHiddenReason`). Their dashboard shows it only if staff choose to, per account
   (`users.leaderboard_hidden_reason_visible`, default `false`); otherwise `/v1/me` returns
   `leaderboardHiddenReason: null`. Showing the account again clears the reason and its visibility.
5. **Three fixed roles.** A super admin's GitHub id is in `SUPER_ADMIN_GITHUB_IDS` (config only,
   never the database, never granted or removed through the app). Admins and moderators are
   appointed by a super admin and stored in `users.staff_role`. GitHub ids, not usernames, because
   a renamed username can be claimed by someone else.
6. **Permissions are fixed in code** (`packages/shared/src/staff.ts`), not configurable. Each
   capability names the least trusted role that has it:

   | Capability    | What it allows                                 | Moderator | Admin | Super |
   | ------------- | ---------------------------------------------- | :-------: | :---: | :---: |
   | `review`      | Overview stats, review queue, user lookup      |     ✓     |   ✓   |   ✓   |
   | `moderate`    | Hide or show on the board, dismiss a review    |     ✓     |   ✓   |   ✓   |
   | `viewStaff`   | See the staff ranked at or below you           |     ✓     |   ✓   |   ✓   |
   | `revokeKeys`  | Revoke a user's API keys                       |           |   ✓   |   ✓   |
   | `readAudit`   | Read the audit log                             |           |   ✓   |   ✓   |
   | `manageStaff` | Appoint, change or remove admins or moderators |           |       |   ✓   |

   [ADR 0011](0011-invite-only-test-site.md) adds an admin `invite` capability when the test site is
   built.

7. **Staff endpoints are `/v1/staff/*`, browser session only.** An API key gets `401`, even a
   super admin's: keys live in editors and leak more easily. `requireStaff(capability)` re-reads
   the role on every request, so removing a role takes effect at once, mid-session.
8. **Staff act only on accounts ranked strictly below them.** Never on themselves or on equal or
   higher staff (`403 outranked`), so a moderator can't hide an admin and nobody can hide a super
   admin. Every action locks the target row first.
9. **Only an existing account can be appointed.** It must have signed in once. The role belongs to
   the user id, so a later username change keeps it.
10. **Every staff write is audited** in `admin_actions` (who, what, to whom, why, when), in the
    same transaction. Reads (lookups, the staff list) aren't actions and aren't audited.
11. **Staff never see project names, API keys or tokens.** Lookup shows totals, languages and
    timing, which is all moderation needs. [extensions.md](../extensions.md#privacy) says publicly
    what staff can see.
12. **The review queue only flags accounts for a human.** Nothing is hidden automatically.
13. **Each staff member sees the staff ranked at or below them.** Super admins see everyone, admins
    see admins and moderators, moderators see moderators. The list shows username, avatar and role.
14. **`/v1/me` returns the caller's own `staffRole`** (`null`, `"moderator"`, `"admin"` or
    `"super_admin"`), so the web shows the admin link. Never returned for anyone else.
15. **The `leaderboard` CLI stays**, for when the web app is down:
    `pnpm --filter @forkyou/api leaderboard list|hide|show` (`hide <username> --reason "…"
    [--show-reason]`), run against `DATABASE_URL`.
16. **Out of scope:** deleting or editing other people's accounts or sessions (editing sessions
    would break the `daily_stats` rollup, [ADR 0023](0023-data-and-speed.md)), and acting as
    another user.

## Why

- **Hiding, not a cap or a ban.** A daily cap penalises honest long days and still lets a cheater
  hit it every day. Being wrongly hidden costs a user only their public place. "Online now" isn't a
  ranking, so it isn't worth cheating for.
- **Hidden looks unknown** so a `404` never says someone was moderated.
- **Reasons:** people have a right to see data held about them, and can't appeal without the
  reason. Staff may still keep a note off the dashboard while looking into an account. Reasons must
  be written as if the user will read them, because the export shows them.
  `leaderboardHiddenReason` defaults to `null` in `packages/shared`, so clients accept older
  servers.
- **Roles over database access.** Direct SQL worked for one maintainer but not for more. The API
  adds a privileged surface, so every staff endpoint has tests for each role and each refusal.
- **Database writers can still make themselves admin or moderator,** but not super admin, and they
  can't appoint staff. Database access already gives full control, so this adds no risk.
- **Off by default.** Without `SUPER_ADMIN_GITHUB_IDS` nobody is a super admin, nobody can be
  appointed and the staff API is unusable, which suits self-hosters.
- **Seeing peers isn't acting on them.** An admin deciding whether to hide someone should know if
  they're a moderator. Nobody learns about staff ranked above them, so super admins stay private.
- **Timing.** API hiding clears the caches, so it shows at once. The CLI writes the database
  directly: the board updates when its cache next refreshes (under a minute), and the change isn't
  audited.
