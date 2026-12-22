# AGENTS.md

Rules for AI coding agents (and humans) in this repository. `CLAUDE.md` imports this file and adds
the workflow.

## Project

ForkYou tracks coding time from editor extensions.

| Path                | What                                               | Stack                                         |
| ------------------- | -------------------------------------------------- | --------------------------------------------- |
| `apps/api`          | Ingestion, auth, stats, presence, staff moderation | Hono on Node, Drizzle ORM, PostgreSQL, Zod    |
| `apps/web`          | Landing, leaderboard, dashboard, settings          | Next.js 16 (App Router), React 19, Tailwind 4 |
| `packages/shared`   | Wire contract used by every client                 | Zod 4 schemas, types, constants               |
| `extensions/vscode` | VS Code extension (`ForkYou.forkyou`)              | VS Code API, esbuild bundle of `shared`       |

Read as needed: `docs/architecture.md` and `docs/adr/README.md` (why: the index first, then only
the ADRs for your area), `docs/tracking.md` (what counts as
coding time), `docs/brand.md` (look and voice).

## Commands

Run from the repository root.

```bash
pnpm install          # install everything
pnpm dev              # api :4000 + web :3000
pnpm check            # lint + typecheck + test (+ scripts) + build: CI. Not in a checkout running pnpm dev
pnpm test             # needs Postgres; uses TEST_DATABASE_URL (default forkyou_v2_test)
pnpm lint:fix         # Biome: format + safe lint fixes
pnpm lint:ci          # what CI lints, formatting and Markdown included, and that generated docs are current
pnpm docs:gen         # regenerate the generated parts of docs/api.md and docs/data-model.md
pnpm test:scripts     # tests for the repo scripts (the commit hook's check) and the sweep's rules
pnpm db:generate      # migration from schema.ts changes (never hand-write migrations)
pnpm db:migrate       # apply migrations to DATABASE_URL
pnpm --filter @forkyou/api db:seed             # demo users and agent accounts; prints demo's API key and cookie
pnpm --filter @forkyou/api db:reset-agent agent-critic  # start an agent's dev account over (new login file)
pnpm --filter @forkyou/api db:rebuild-rollups  # recompute daily_stats from coding_sessions
pnpm --filter @forkyou/api db:award-badges     # award the badges everyone's history earned
pnpm --filter forkyou package && pnpm --filter forkyou check:package  # build and check the .vsix
node .claude/skills/verify-ui/sweep.mjs --pages '/' --session-file .agent-main-session  # look at pages (docs/development.md)
```

One package: `pnpm --filter @forkyou/api test`. One file:
`pnpm --filter @forkyou/api exec vitest run test/ingest.test.ts`.

## Rules

### Contract first

- Every request/response shape lives in `packages/shared/src/schemas.ts`, every limit in
  `packages/shared/src/constants.ts`. The API validates with them, the web imports their types.
  Never redefine shapes locally.
- Badges (ADR 0026) are defined once in `packages/shared/src/badges.ts` (ids, families, tier
  thresholds). Never rename an id: it's stored in `user_badges` and names `badge-<id>.svg`.
- Contract changes must be additive (new optional fields): shipped extensions can't upgrade.
  Document every change in `docs/api.md`.
- Consumers import `packages/shared`'s compiled `dist`: rebuild it after edits
  (`pnpm --filter @forkyou/shared build`) or run through turbo.

### API (`apps/api`)

- Thin handlers: `validate()` (`src/lib/validate.ts`), call a `src/services/` function, return JSON.
  Services hold the logic and take `db` (and `now`) as arguments.
- A `/v1` endpoint goes in its area's router in `src/routes/v1/` (one file per area, full paths,
  no `.use()`); `src/routes/v1.ts` only mounts them. Staff endpoints are in `src/routes/staff.ts`.
- Errors: throw `AppError(status, code, message)`. Every non-2xx uses
  `{ "error": { "code", "message" } }`. Never leak stack traces or SQL.
- Time: `c.var.deps.now()` in handlers, never `new Date()`.
- Never reveal whether an account exists or that staff hid it: an endpoint taking a username
  answers an unknown name and a staff-hidden account exactly alike (status, body, headers), also
  to someone the account blocked. Two things may be revealed (ADR 0027): a profile-off account
  (its private page is for everyone) and a block, to the person blocked (`403 blocked_you`, and a
  profile showing only "<name> has blocked you"). `test/api-rules.test.ts` checks every route
  with a username in its path, and those it lists by hand (add a body or query one there); test other cases with `expectSameAnswer` (`test/helpers.ts`). ADR 0027
  promises this publicly.
- A read-then-write on a row two requests can change at once takes a lock first (advisory lock,
  `select … for update`, or one checked conditional `update … returning`). Test the race with
  `untilSomeoneWaitsOnALock` (`test/helpers.ts`), never a sleep.
- Id lists with no fixed cap go as one array parameter (`= any('{…}'::uuid[])`), not `inArray`
  (Postgres caps parameters at 65,535 and the SQL would vary by length). `inArray` is fine for small
  capped lists.
- A per-caller response is never stored in a shared cache (API or HTTP): it sends
  `Cache-Control: private, no-store`. `requireAuth` sets that on every route behind it; a public
  route that answers some callers differently (a friend's view of a profile) sets it itself.
  Everyone-alike answers may be cached; a new one goes in `PUBLIC_ROUTES` in
  `test/cache-control.test.ts`.
- Auth: `requireAuth("apiKey")` for editor endpoints, `requireAuth("session")` for web-only, both
  when either works. API keys can never create API keys.
- Staff: `requireStaff(capability)` (`src/middleware/staff.ts`); roles and capabilities fixed in
  `packages/shared/src/staff.ts` (ADR 0024), super admins added by `src/lib/staff.ts`. Every staff
  action writes `admin_actions` in the same transaction (`test/api-rules.test.ts` checks every
  staff route), and locks the target user first (`lockTarget`).
- Store only SHA-256 hashes of tokens and keys (`src/lib/crypto.ts`). Plaintext API keys are
  returned once, at creation.
- No CORS: browsers reach the API only via the web app's `/api` rewrite.
- ESM `NodeNext`: relative imports end in `.js`, in `packages/shared` too.

### Database

- Schema is `apps/api/src/db/schema.ts`. Change it, run `pnpm db:generate`, commit the SQL and
  `drizzle/meta`. Never edit a merged migration.
- Invariants (`docs/data-model.md`): a user's sessions never overlap; `coding_sessions.id` is
  client-generated and globally unique; one user per GitHub id.
- Every write to `coding_sessions` goes through `ingestSessions` (per-user advisory lock, keeps
  `daily_stats` equal to the sessions, ADR 0023). Otherwise run `db:rebuild-rollups`.

### Web (`apps/web`)

- Server components fetch via `src/lib/api.server.ts`; client components via `api()` in
  `src/lib/api.client.ts` (through `/api`).
- Next deduplicates identical GET `fetch` calls within one page render, `generateMetadata`
  included and even with `cache: "no-store"`: the header and the page both calling `getMe()` cost
  one `/v1/me` request. Don't add React `cache()` or a context for that (#167 measured it). It
  only applies while rendering components, not in route handlers such as `/share/card`.
- Next 16: `await` `cookies()`, `headers()`, `params`, `searchParams`.
- No `revalidate` on a server fetch whose answer can become a 404 (Next keeps serving the stored
  200): use `cache: "no-store"`, as `getPublicProfile` does.
- No `revalidate` on a fetch of something the API caches and clears on writes (the boards,
  profiles): a second copy in Next's cache hides the change. `getLeaderboard` is `no-store` (#171).
- Tailwind with the tokens in `src/app/globals.css` (`bg-surface`, `text-muted`, `bg-accent`,
  `text-win`, `font-display`, `font-pixel`, `led-matrix`, …). No hardcoded colours; light and dark
  both work. Usage rules are in `docs/brand.md` (e.g. `font-pixel` only on dark LED panels).
- Build visual components ourselves; for hard-to-get-accessible behaviour (dialogs, menus, tabs,
  tooltips) use the unstyled Radix primitive, added in the PR that first needs it. No styled
  component libraries.
- Reuse `src/components/ui/` (import from `@/components/ui`; all shown on `/dev/ui`) before adding
  one. Inputs labelled, ARIA roles where Biome asks, keyboard reachable.
- Ember is `<Ember>` (`src/components/ember.tsx`): lines built from the user's real numbers, never
  made up; still under reduced motion.
- Share cards (ADR 0010): text from pure functions in `src/lib/share-cards.ts`, image `ShareCard`
  (`src/components/share/`) drawn by `next/og` at `/share/card` (flexbox and inline styles; keep its
  per-style palette in step with `globals.css`). Never a project name or anyone but the user. The
  dialog asks `/share/card/options` which cards it can make; both routes load their inputs with
  `cardInputFor` (`src/lib/share-card-input.server.ts`) from the same fetches, so they agree
  unless the API's board refreshes between the two requests.
- Charts (`DayByDay`, `WhenYouCode`, `Streak`, their `…Preview` versions) live in
  `src/components/charts/`, rules in `src/lib/` (`day-rows.ts`, `heatmap.ts`, `streak-track.ts`).
  Reuse them wherever stats are drawn; `src/lib/sample-week.ts` when there's no real data.
- Badges are drawn via `badgeArt()` and the shelf/progress helpers in `src/lib/badges.ts`.
- Board rows are always `BoardRow` (`src/components/board/`, goals in `src/lib/board.ts`); a list
  of them is `BoardList`, and the leaderboard's Everyone / Friends tabs are `LeaderboardView`
  (`TabList variant="led"` for tabs on an LED panel).
- Lists of your friends, requests or blocks are `FriendGroups` (`src/components/friends/`), fed by
  a parent that keeps the lists: your profile's `FriendsDialog` and Settings' `FriendsSettings`.
- A part that loads data on the client when the page opens holds the page's ready marker until
  it's in (`holdPageReady`, `src/lib/page-ready.ts`): the `verify-ui` sweep waits for it.
- Live friend events reach the web through `useFriendNotifications` in the account menu only. Don't
  open another `EventSource`: each tab's streams count against `MAX_EVENT_STREAMS_PER_USER`. A
  page that should follow an event gets it as fresh server data (the hook calls `router.refresh()`).

### Extensions (`extensions/*`)

- Logic in modules that don't import `vscode` (session tracking, queue, API client), unit-tested;
  `extension.ts` only wires editor events (ADR 0021).
- Follow `docs/extensions.md`; never send anything outside the shared schema.
- Bump `version` and update `CHANGELOG.md` for every user-visible change.

### Tests

A change without tests isn't done.

- Cover every service rule, every endpoint's success and failure paths (401, 400, 404, each
  rejection reason), every bug fix (regression test) and pure helpers.
- API integration tests in `apps/api/test/*.test.ts` against real Postgres, never DB mocks, using
  `apps/api/test/helpers.ts` (`setupTestDb`, `makeApp`, `createUserWithKey`,
  `createUserWithSession`, `session()`). Tables are truncated between cases; setup refuses database
  names without "test".
- Unit tests next to the source (`*.test.ts`); web component tests next to the component
  (`*.test.tsx`, starting `// @vitest-environment jsdom`), querying by role and label.
- Deterministic: fixed `NOW` and `deps.now`, no network (`fakeGithub()`), no sleeps, any order.
- Names state the behaviour; arrange, act, assert; no logic in assertions; exact values, not just
  status codes.
- Never weaken a test to pass (deleted assertions, looser matchers, `.skip`, longer timeouts). If a
  test is wrong, explain why before changing it.

### Style

- Biome (`biome.json`): 2-space indent, double quotes, 100 columns.
- TypeScript strict with `noUncheckedIndexedAccess`. No `any`; no `!` unless the invariant is
  obvious and local.
- Comments explain why. Public service functions have a doc comment stating their guarantees (see
  `ingestSessions`); keep it accurate.

## Definition of done

1. `pnpm lint:ci`, `pnpm typecheck` and `pnpm test` pass locally, and CI (`pnpm check`) is green.
2. Tests cover the change, failure paths included.
3. Docs updated (`CLAUDE.md` → Documentation); decisions that are hard to reverse get an ADR.
4. `AGENTS.md`, `CLAUDE.md` and `docs/` still describe the project as it is.

## Don'ts

- No features 2.0 cut (colleges, devlogs, experience, "wrapped", configurable roles) without an
  ADR. Staff roles are fixed in code (ADR 0024).
- No shared-secret request signing in extensions: client secrets are public (ADR 0022).
- No Redis, queues or more rollup tables without a measured need (ADR 0023), recorded in
  `docs/performance.md`.
- No `.env` files, real API keys or production data in commits.
- No TypeScript 7.x yet: Next.js and tooling need the 6.x JS API.
