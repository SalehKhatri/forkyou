# AGENTS.md

Code rules for ForkYou: only what the code can't show you, each with its reason. `CLAUDE.md` adds
how to work.

## Tests

`pnpm test` needs Postgres (`pg_isready`, else `docker compose up -d postgres`) and uses
`forkyou_v2_test`, never the dev database. A run empties that database's tables, so run one at a
time. If Postgres is down, say so: never skip the tests.

- A query rewritten for speed gets a test in `apps/api/test/` comparing its answer with a
  brute-force query over `coding_sessions`, at midnight UTC and at the window boundary to the
  millisecond: `pnpm perf:bench` only times it.
- Never weaken a test to make it pass (deleted assertions, looser matchers, longer timeouts): it
  hides the bug the test was written for. If a test is wrong, say why before changing it.

## Contract and data

- Contract changes are additive (new optional fields): shipped extensions can't upgrade.
- Request and response shapes live only in `packages/shared` (schemas and limits): the API, the web
  and the extension must agree, so a local copy drifts silently.
- Store only SHA-256 hashes of tokens and keys (`src/lib/crypto.ts`): a database leak must not leak
  logins.
- Migrations stay rollback-safe (expand, migrate, contract; new columns nullable or defaulted):
  the previous API keeps running on the new schema during a deploy.

## API

- A username never reveals whether an account exists or was hidden, except that a staff-hidden
  account's accepted friends see "not available" (ADR 0029, decision 13; not built yet, #178): the
  promise is public. `test/api-rules.test.ts` finds routes with a name in the path; a route taking one in
  its body or query goes in its list by hand, because the test can't see it.
- A read-then-write on a row two requests can change at once takes a lock first (advisory lock,
  `select … for update`, or one checked conditional `update … returning`), or both requests pass
  the check. Test the race with `untilSomeoneWaitsOnALock`.
- An id list with no fixed cap goes as one array parameter (`= any('{…}'::uuid[])`), not
  `inArray`: Postgres caps a query at 65,535 parameters.
- API keys can never create API keys: a leaked key must not be able to mint more.

## Web

- No `revalidate` on a server fetch whose answer can become a 404: Next keeps serving the stored
  200. Use `cache: "no-store"`, as `getPublicProfile` does.
- No `revalidate` on a fetch of something the API caches and clears on writes (the boards,
  profiles): a second copy in Next's cache hides the change (#171).
- Next already deduplicates identical GET fetches within one render, `generateMetadata` included
  and even with `no-store`. Don't add React `cache()` or a context for it (#167 measured it).
  Route handlers such as `/share/card` don't get this.
- Ember's lines come from the user's real numbers, never made up: it's a promise about their data.
- Share cards show only the user: never a project name or anyone else (ADR 0010).

## Don'ts

- No Redis, queues, brokers or more rollup tables without a measured need recorded in
  `docs/performance.md` (ADR 0023): Postgres has been fast enough, and each adds something to run.
- No shared-secret request signing in extensions: a client's secret is public (ADR 0022).
- No TypeScript 7.x yet: Next.js and the tooling need 6.x's JS API.
- No feature 2.0 cut (colleges, devlogs, experience, "wrapped", configurable roles) without an
  ADR: they were cut on purpose.

## Until #203's checks land

Each line goes when its check in #203 ships.

- Colours come from the tokens in `apps/web/src/app/globals.css`, never hardcoded, in light and
  dark: `docs/brand.md` gives each one meaning.
- Every package declares `"license": "MIT"`; dependencies are MIT-compatible (MIT, BSD, ISC,
  Apache-2.0): the project is MIT. Ask before GPL, AGPL, SSPL, BUSL or non-commercial ones.
- No styled component libraries: we draw our own, with unstyled Radix only for dialogs, menus,
  tabs and tooltips, which are hard to make accessible.
- Never rename a badge id: it's stored in `user_badges` and names `badge-<id>.svg`.
- Schema changes go through `pnpm db:generate`; never hand-write a migration or edit a merged one:
  databases that already ran it would drift from the code.
- A user-visible extension change bumps `version` and adds a `CHANGELOG.md` entry: users read it
  in the Marketplace.
- `docs/` says what's true now: no dated logs or archive folders, since git keeps history
  (`CHANGELOG.md` is the exception). A `TODO` names its issue (`TODO(#N)`), or nothing tracks it.
