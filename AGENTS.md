# AGENTS.md

Instructions for AI coding agents (and humans) working in this repository. Read this before
making changes. `CLAUDE.md` imports this file.

## Project

ForkYou tracks coding time from editor extensions. Four parts:

| Path                | What                                               | Stack                                         |
| ------------------- | -------------------------------------------------- | --------------------------------------------- |
| `apps/api`          | Ingestion, auth, stats, presence, staff moderation | Hono on Node, Drizzle ORM, PostgreSQL, Zod    |
| `apps/web`          | Landing, leaderboard, dashboard, settings          | Next.js 16 (App Router), React 19, Tailwind 4 |
| `packages/shared`   | Wire contract used by every client                 | Zod 4 schemas, types, constants               |
| `extensions/vscode` | VS Code extension (`ForkYou.forkyou`)              | VS Code API, esbuild bundle of `shared`       |

Architecture and reasoning: `docs/architecture.md` and `docs/adr/`. What counts as coding time:
`docs/tracking.md`. How ForkYou looks and sounds: `docs/brand.md`.

### Extensions (`extensions/*`)

- Keep logic in modules that don't import `vscode` (session tracking, queue, API client) and
  unit-test them; `extension.ts` only wires them to editor events. See ADR 0005.
- Follow the protocol in `docs/extensions.md`, and never send anything outside the shared schema.
- Shipped extensions can't be upgraded instantly: bump `version` and update `CHANGELOG.md` for
  every user-visible change.

## Commands

Run from the repository root.

```bash
pnpm install          # install everything
pnpm dev              # api :4000 + web :3000
pnpm check            # lint + typecheck + test (+ scripts) + build. Must pass before you say you're done.
pnpm test             # needs Postgres; uses TEST_DATABASE_URL (default forkyou_v2_test)
pnpm lint:fix         # Biome: format + safe lint fixes
pnpm test:scripts     # tests for the repo scripts (the commit hook's check)
pnpm db:generate      # migration from schema.ts changes (never hand-write migrations)
pnpm db:migrate       # apply migrations to DATABASE_URL
pnpm --filter @forkyou/api db:seed             # demo users; prints an API key and a session cookie
pnpm --filter @forkyou/api db:rebuild-rollups  # recompute daily_stats from coding_sessions
pnpm --filter @forkyou/api db:award-badges     # award the badges everyone's history earned
pnpm --filter forkyou package && pnpm --filter forkyou check:package  # build and check the .vsix
node scripts/worktree.mjs feat/my-branch      # a worktree for a branch, beside the repo (docs/development.md)
node scripts/worktree.mjs feat/my-branch --preview  # plus a seeded database to run its app on
node .claude/skills/verify-ui/sweep.mjs --pages '/' --session-file <file>  # look at pages (docs/development.md)
```

Run a single package: `pnpm --filter @forkyou/api test`, `pnpm --filter @forkyou/web typecheck`.
Run a single test file: `pnpm --filter @forkyou/api exec vitest run test/ingest.test.ts`.

## Rules

### Contract first

- Every request/response shape lives in `packages/shared/src/schemas.ts`; every limit in
  `packages/shared/src/constants.ts`. The API validates with them and the web imports their types.
  Don't redefine shapes locally.
- Badges (ADR 0014) are defined once in `packages/shared/src/badges.ts`: ids, families and tier
  thresholds, so the API awards exactly what the web shows. Ids are stored in `user_badges` and
  name the artwork (`badge-<id>.svg`), so never rename one.
- A contract change is a breaking change for shipped extensions unless it's additive. Prefer adding
  optional fields. Document every change in `docs/api.md`.
- After editing `packages/shared`, rebuild it (`pnpm --filter @forkyou/shared build`) or run
  through turbo (`pnpm build`/`pnpm dev`), because consumers import its compiled `dist`.

### API (`apps/api`)

- Handlers stay thin: validate (`validate()` from `src/lib/validate.ts`), call a function in
  `src/services/`, return JSON. Business logic goes in services and takes `db` (and `now`) as
  arguments so it can be tested directly.
- Errors: throw `AppError(status, code, message)`. Every non-2xx response uses the envelope
  `{ "error": { "code", "message" } }`. Never leak stack traces or SQL.
- Time: use `c.var.deps.now()` in handlers, never `new Date()` directly, so tests can control the clock.
- Never reveal whether an account exists, or why it can't be seen. An endpoint that takes a
  username answers an unknown account, one with its profile off, one hidden by staff and one that
  blocked the caller exactly alike: same status, body and headers. The only exceptions are what the
  caller already knows: a request or friendship between them lets a profile-off account be reached
  (never a staff-hidden one), and their own block on someone is theirs to see. Test it by comparing
  the responses (`expectSameAnswer` in `test/helpers.ts`). ADR 0012 and ADR 0017 promise this in
  public.
- A read-then-write on a row two requests can change at once (accepting what someone else can
  cancel, a counter, a pair) takes a lock first: an advisory lock, `select … for update`, or one
  conditional `update … returning` whose result you check. Test the race by holding the other
  side's transaction open (`untilSomeoneWaitsOnALock` in `test/helpers.ts`), not with a sleep.
- Pass a list of ids with no fixed upper size (a user's friends, everyone flagged) as one array
  parameter (`= any('{…}'::uuid[])`), not one parameter each (`inArray`): Postgres stops at 65,535
  parameters, and the SQL would change with every list's length. `inArray` is fine for a list with
  a small cap, like one upload's sessions.
- A response that depends on who's asking is never stored in a shared cache, in the API or over
  HTTP. A new endpoint that answers some callers differently from others (a friend's view of a
  profile, a friends board) sends `Cache-Control: private, no-store`. Public, everyone-alike
  answers may be cached.
- Auth: `requireAuth("apiKey")` for editor endpoints, `requireAuth("session")` for web-only
  endpoints, both when either is fine. API keys must never be able to create API keys.
- Staff: staff endpoints use `requireStaff(capability)` (`src/middleware/staff.ts`). Roles and
  capabilities are fixed in `packages/shared/src/staff.ts` (ADR 0009), so the web's staff pages show
  exactly what the API allows; `src/lib/staff.ts` adds the super admins from the config. Every staff
  action writes an `admin_actions` row in the same transaction, and an action on another user locks
  them first (`lockTarget`) so the rank check can't race.
- Secrets: store only SHA-256 hashes of tokens and keys (`src/lib/crypto.ts`). Plaintext API keys
  are returned once, at creation.
- No CORS. Browsers reach the API only via the web app's `/api` rewrite. Don't add CORS
  middleware; it would expose the cookie-authenticated endpoints.
- ESM with `NodeNext` resolution: relative imports need the `.js` extension
  (`import { x } from "./foo.js"`), also in `packages/shared`.

### Database

- Schema: `apps/api/src/db/schema.ts`. Change it, then `pnpm db:generate`, then commit the
  generated SQL and `drizzle/meta`. Never edit a migration that has been merged.
- Invariants the code relies on (see `docs/data-model.md`): a user's coding sessions never
  overlap; `coding_sessions.id` is client-generated and globally unique; one user per GitHub id.
- Ingestion takes a per-user advisory lock. Keep any new write path to `coding_sessions` inside
  `ingestSessions` so the overlap guarantee holds and the `daily_stats` rollup stays equal to the
  sessions (ADR 0006). If sessions are ever changed outside it, run `db:rebuild-rollups`.

### Web (`apps/web`)

- Server components fetch through `src/lib/api.server.ts` (forwards cookies). Client components
  call `api()` from `src/lib/api.client.ts`, which goes through `/api`.
- Next 16: `cookies()`, `headers()`, `params` and `searchParams` are async, so `await` them.
- Don't give a server fetch `revalidate` if its answer can turn into a 404 (a profile switched off
  or hidden): Next only stores 200s, so it would go on serving the old page. Use
  `cache: "no-store"` and rely on the API's own cache, as `getPublicProfile` does.
- Styling: Tailwind using the design tokens in `src/app/globals.css` (`bg-surface`, `text-muted`,
  `bg-accent`, `text-win`, `font-display`, `font-pixel`, `led-matrix`, …). Don't hardcode colours;
  both light and dark must work. How and when to use each is in `docs/brand.md`: for example,
  `font-pixel` only on dark LED panels, and Ember's lines come from the user's real numbers.
- Components: build the visual ones ourselves with those tokens. For behaviour that's hard to get
  accessible (dialogs, menus, tabs, tooltips), use the matching unstyled Radix primitive, added in
  the PR that first needs it. Don't add styled component libraries.
- Ember is `<Ember>` (`src/components/ember.tsx`). Pass her lines built from the user's real numbers;
  she never makes one up, and she stays still under reduced motion.
- Reuse primitives from `src/components/ui/` (import them from `@/components/ui`) before creating
  new ones; `/dev/ui` shows them all in both themes while `pnpm dev` runs. Keep components
  accessible: labels on inputs, ARIA roles where Biome asks, keyboard reachable.
- Share cards (ADR 0010): what a card says is pure functions in `src/lib/share-cards.ts`. The image
  is `ShareCard` (`src/components/share/`), drawn by `next/og` at `/share/card`. That's flexbox
  and inline styles only, so its palette is written out per style there; keep it in step with
  `globals.css`. Never put a project name, or anyone but the user, on a card.
- Charts (`DayByDay`, `WhenYouCode`, `Streak`, and their read-only `…Preview` versions) live in
  `src/components/charts/`; their rules and Ember's lines are pure functions in `src/lib/`
  (`day-rows.ts`, `heatmap.ts`, `streak-track.ts`). Reuse them wherever stats are drawn, with
  `src/lib/sample-week.ts` when there's no real data to show (docs/brand.md → Charts).
- Badge images come from `badgeArt()` in `src/lib/badges.ts`, which picks the tier's file and the
  size that keeps the pin the same across tiers. Use it wherever a badge is drawn, along with the
  shelf and progress helpers there (docs/brand.md → Badges and row styles).
- The board (`Board`, `BoardRow`) lives in `src/components/board/`, with its goals in
  `src/lib/board.ts`. Use `BoardRow` wherever someone's board row is shown, so every board looks
  the same (docs/brand.md → The board).

### Tests

- New behaviour needs tests. API tests run against a real Postgres. Don't mock the database.
  Use helpers in `apps/api/test/helpers.ts` (`setupTestDb`, `makeApp`, `createUserWithKey`,
  `session`, fixed `NOW`).
- Tests truncate all tables between cases; the setup refuses database names without "test".
- Pure logic (formatting, schema rules) gets unit tests next to the file (`*.test.ts`). Web
  components get tests next to them too (`*.test.tsx`, starting with `// @vitest-environment
  jsdom`), using Testing Library to query by role and label.

### Style

- Biome formats and lints (`biome.json`). 2-space indent, double quotes, 100-column lines.
- TypeScript strict with `noUncheckedIndexedAccess`. No `any`; no non-null `!` unless the
  invariant is obvious and local.
- Comments explain _why_, not what. Keep the doc comments on services accurate when behaviour changes.

## Definition of done

1. `pnpm check` passes.
2. Tests cover the change, including the failure path.
3. Docs updated if you changed behaviour, the API contract, setup, env vars or deployment:
   `docs/api.md`, `docs/data-model.md`, `docs/development.md`, `docs/deployment.md`, `.env.example`.
4. Significant design decisions get a short ADR in `docs/adr/` (copy the format of an existing one).
5. `AGENTS.md`, `CLAUDE.md` and everything in `docs/` still describe the project as it is after your
   change. If your change made a sentence in them false, fix it in the same change.

## Don'ts

- Don't add features that 2.0 deliberately cut (colleges, devlogs, experience, "wrapped",
  configurable roles) without an ADR. Keeping scope small is a goal. Staff roles are fixed in code
  (ADR 0009); don't make them configurable or add new ones without a new ADR.
- Don't reintroduce shared-secret request signing in extensions. Secrets shipped in a client are
  public (ADR 0002).
- Don't add Redis, queues or more rollup tables until there's a measured need (ADR 0003, ADR 0006).
  Record the measurement in `docs/performance.md`.
- Don't commit `.env` files, real API keys or production data.
- Don't upgrade TypeScript to 7.x yet: Next.js and tooling still need the 6.x JS API.
