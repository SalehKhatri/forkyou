# Architecture decisions

Decisions that are hard to reverse: the data model, privacy promises, architecture, security.
Read this index first, then only the ADRs for the area you touch. Everything else goes in the PR
description.

## Writing one

- Copy [TEMPLATE.md](TEMPLATE.md): Context, Decisions, Why; one page; an Area from the table below.
- Never rewrite one once accepted: a decision's record must not change under the code that relied
  on it. Supersede it with a new one, delete the old file and add it to the Replaced table.
- `pnpm docs:gen` writes the Active table. `pnpm docs:check` fails on a comment or doc citing a
  replaced number; `node scripts/docs/adr.mjs --fix` rewrites them.

## Areas

| Area         | Paths                                                                                                                                                                                                                                                                             |
| ------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| architecture | `package.json`, `turbo.json`, `apps/web/next.config.ts`, `packages/shared/`, `extensions/vscode/`                                                                                                                                                                                 |
| ingestion    | `apps/api/src/services/ingest.ts`, `apps/api/src/routes/v1/sessions.ts`, `apps/api/src/routes/v1/presence.ts`, `apps/api/src/services/presence.ts`                                                                                                                                |
| data         | `apps/api/src/db/`, `apps/api/src/services/leaderboard.ts`, `apps/api/src/services/rollups.ts`, `apps/api/src/services/stats.ts`, `apps/api/src/routes/v1/leaderboard.ts`, `apps/api/src/lib/cache.ts`                                                                            |
| staff        | `apps/api/src/routes/staff.ts`, `apps/api/src/services/staff.ts`, `apps/api/src/services/moderation.ts`, `apps/api/src/services/review.ts`, `apps/api/src/services/overview.ts`, `apps/api/src/middleware/staff.ts`, `packages/shared/src/staff.ts`, `apps/web/src/app/admin/`    |
| profiles     | `apps/api/src/services/profile.ts`, `apps/api/src/services/friends.ts`, `apps/api/src/routes/v1/users.ts`, `apps/api/src/routes/v1/friends.ts`, `apps/api/src/routes/v1/events.ts`, `apps/web/src/app/u/`, `apps/web/src/components/profile/`, `apps/web/src/components/friends/` |
| badges       | `packages/shared/src/badges.ts`, `packages/shared/src/row-styles.ts`, `apps/api/src/services/badges.ts`, `apps/api/src/services/badge-rules.ts`, `apps/api/src/services/rank-badges.ts`, `apps/api/src/services/row.ts`, `apps/web/src/lib/badges.ts`                             |
| sharing      | `apps/web/src/app/share/`, `apps/web/src/components/share/`, `apps/web/src/lib/share-cards.ts`                                                                                                                                                                                    |
| launch       | Nothing yet: the invite-only test site (#68–#71)                                                                                                                                                                                                                                  |

## Active

<!-- generated:adr-index start: run `pnpm docs:gen`, don't edit by hand -->

| ADR                                       | Title                                                             | Area         | Status   |
| ----------------------------------------- | ----------------------------------------------------------------- | ------------ | -------- |
| [0010](0010-share-cards.md)               | Shareable stat cards, as images only                              | sharing      | accepted |
| [0011](0011-invite-only-test-site.md)     | An invite-only test site before launch                            | launch       | accepted |
| [0021](0021-architecture.md)              | Architecture: API, web, contract and extension                    | architecture | accepted |
| [0022](0022-trusting-clients.md)          | Trusting what clients send                                        | ingestion    | accepted |
| [0023](0023-data-and-speed.md)            | Data and speed: Postgres only, the daily rollup, recomputed ranks | data         | accepted |
| [0024](0024-moderation-and-staff.md)      | Moderation and staff roles                                        | staff        | accepted |
| [0026](0026-badges-rows-and-time-zone.md) | Badges, row styles and the saved time zone                        | badges       | accepted |
| [0030](0030-profiles-and-friends.md)      | Profiles and friends: who sees what                               | profiles     | accepted |
| [0032](0032-display-names.md)             | Display names, and a welcome step after the first sign-in         | profiles     | accepted |

<!-- generated:adr-index end -->

## Replaced

Merged into a later ADR and deleted (git has the history). This table says where each one went;
`pnpm docs:check` fails on a comment or doc still citing one (`node scripts/docs/adr.mjs --fix`).

| ADR  | Title                                                                                                  | Replaced by                               |
| ---- | ------------------------------------------------------------------------------------------------------ | ----------------------------------------- |
| 0001 | Separate API service and Next.js web app                                                               | [0021](0021-architecture.md)              |
| 0002 | No shared-secret request signing                                                                       | [0022](0022-trusting-clients.md)          |
| 0003 | Postgres only; no Redis, queues or rollups (for now)                                                   | [0023](0023-data-and-speed.md)            |
| 0004 | Overlap-based plausibility instead of per-batch duration checks                                        | [0022](0022-trusting-clients.md)          |
| 0005 | VS Code extension 2.0 lives in the monorepo and replaces 1.x in place                                  | [0021](0021-architecture.md)              |
| 0006 | Roll sessions up into daily_stats for the leaderboard                                                  | [0023](0023-data-and-speed.md)            |
| 0007 | The maintainer can hide accounts from the leaderboard                                                  | [0024](0024-moderation-and-staff.md)      |
| 0008 | Users can see why they were hidden from the leaderboard                                                | [0024](0024-moderation-and-staff.md)      |
| 0009 | Staff roles: a super admin, admins and moderators                                                      | [0024](0024-moderation-and-staff.md)      |
| 0012 | Public profiles                                                                                        | [0030](0030-profiles-and-friends.md)      |
| 0013 | Staff see the staff ranked at or below them                                                            | [0024](0024-moderation-and-staff.md)      |
| 0014 | Badges                                                                                                 | [0026](0026-badges-rows-and-time-zone.md) |
| 0015 | Row styles, titles and pinned badges                                                                   | [0026](0026-badges-rows-and-time-zone.md) |
| 0016 | Rank movement, recomputed rather than stored                                                           | [0023](0023-data-and-speed.md)            |
| 0017 | Friends                                                                                                | [0030](0030-profiles-and-friends.md)      |
| 0018 | Your friends and requests live on your profile                                                         | [0030](0030-profiles-and-friends.md)      |
| 0019 | A switched-off profile shows a private page, not a 404                                                 | [0030](0030-profiles-and-friends.md)      |
| 0020 | The saved time zone also draws your own week                                                           | [0026](0026-badges-rows-and-time-zone.md) |
| 0025 | Profiles and friends (blocks were kept secret from the blocked person)                                 | [0030](0030-profiles-and-friends.md)      |
| 0027 | Profiles and friends (a friend hidden by staff answered friends with a 404, friends lived in a dialog) | [0030](0030-profiles-and-friends.md)      |
| 0028 | Profiles and friends (friend links, and Settings kept the link and blocks)                             | [0030](0030-profiles-and-friends.md)      |
| 0029 | Profiles and friends (Settings kept a Friends line pointing to the page)                               | [0030](0030-profiles-and-friends.md)      |
| 0031 | Display names (the welcome step came only after sign-in, the tally promised too much)                  | [0032](0032-display-names.md)             |
