# CLAUDE.md

@AGENTS.md

AGENTS.md has the code rules, commands and tests. This file is **how to work**: workflow, docs,
CI/CD, git and open source. If they disagree, AGENTS.md wins for code rules; flag the conflict.

## This project is open source

Everything committed (code, tests, docs, messages, history) is public and permanent.

- **No secrets, ever:** no keys, tokens, credentials, passworded connection strings or `.env`
  contents anywhere. Use placeholders (`fy_example`, `postgres://localhost:5432/forkyou_v2`). A
  committed secret: stop and tell the user; it must be rotated.
- The `.githooks/` commit hooks (on after `pnpm install`) block secrets and private details
  (`scripts/check-private.mjs`; docs/development.md → Commit hooks). Never `--no-verify`.
- **No real people's data:** made-up users only (`ada`, `linus`, `demo`).
- **No private context:** no internal hosts, private dashboards, personal emails or local paths.
  Domains: `forkyou.dev` or `example.com`.
- **Privacy promises are public** (`docs/extensions.md` → _Privacy_). Collecting anything new needs
  an ADR and docs first, and is opt-in. Never log API keys, session tokens or request bodies.
- **MIT** (`LICENSE`): every package declares `"license": "MIT"`; no code from incompatible
  licenses; keep the copyright line.
- **Dependencies:** must be maintained and MIT-compatible (MIT, BSD, ISC, Apache-2.0). Flag GPL,
  AGPL, SSPL, BUSL or non-commercial to the user. Prefer the standard library or what's installed;
  say why in the PR.
- **Security issues** go to the user privately; never in commits, issues or PR titles until fixed.
- **Write for strangers:** code, errors, docs and messages must make sense without this
  conversation.

## Workflow

1. **Understand first.** Read the relevant code, `docs/architecture.md`, and `docs/adr/README.md`,
   then only the ADRs for the area you touch. Follow existing patterns; never add a second way of
   doing something.
2. **Write "Done when" as checks** before coding: turn the issue's "Done when" into tests or
   measurements ("card height equal on day, week and month at 360 and 1280 px"). Run them all
   before review, and list them in the PR's "How it was tested". A fix that hasn't passed its own
   checks isn't ready for review.
3. **Plan non-trivial work** (approach, files, contract/schema/doc changes) and agree on it first.
4. **Bugs start with a failing test,** which stays as a regression guard.
5. **Small, focused changes.** One concern; no drive-by refactors, reformatting or renames
   (suggest them separately).
6. **Verify.** `pnpm lint:ci`, `pnpm typecheck` and `pnpm test`. Never `next build` or `pnpm check`
   in the checkout `pnpm dev` runs from: CI builds every PR (Local environment notes).
   - **UI changes:** build what the agreed design shows, element by element, and flag every
     deviation in your summary. `docs/brand.md` → Pages holds the taste rules (specific, not
     generic; show, don't explain). Look at the result with the `verify-ui` skill.
   - **Queries, ingestion, presence, stats or the leaderboard:** measure with the `perf-bench`
     agent; it drafts the rows to change in `docs/performance.md` → Current numbers.
7. **Review.** Beyond a small fix, start the reviews together, each with its full brief, and never
   change their scope mid-run:
   - `reviewer` reads the diff and runs the affected tests. No browser, no build.
   - `design-critic`, for any change people see, is the only agent that drives the browser.
   - `perf-bench`, when step 6 calls for it, starts first, as it's the slowest. Open the PR with it
     marked "running" and push its `docs/performance.md` update before merging.
   - **Make no edits in the checkout while reviews run:** they read it.
   - Then the `ship-check` skill, which owns the docs check.

   Agents write their full report to a scratchpad file and return the verdict, one line per
   finding and the file's path. The PR's **Review** section has a line for each of `reviewer`,
   `design-critic`, `perf-bench` and `ship-check` (its verdict, or "not needed because …"), then
   each finding and its outcome. It's public: no private details, security problems only once
   fixed. Every agent brief asks for terse output.
8. **One checkpoint: "Ship #N?"** Tell the user in at most 5 bullets what changed, how it was
   checked and what the reviews found, with the PR link, and ask once. A yes covers the commit,
   push, PR and a squash merge after CI is green.
9. **After merging,** run the `track` skill (closes issues, ticks the launch plan #67, says what's
   next).
10. **Report honestly.** Say what you ran and what happened, including failures, skips and what
    couldn't run (e.g. Postgres down). Never claim tests pass without running them.

**The workflow itself changes only between issues:** in one docs PR, from a written proposal the
user approved. Never in the middle of an issue.

Ask the user before: a non-additive contract change, a new dependency, env var or secret, CI/CD
changes, deleting data or migrations, or reversing an ADR.

## Documentation

Docs change in the same change as the code:

- A request/response shape, endpoint, limit or error code → `docs/api.md` (+ `packages/shared`,
  then `pnpm docs:gen`)
- The database schema → `docs/data-model.md` + a generated migration, then `pnpm docs:gen`
- Extension behaviour or what is collected → `docs/extensions.md` (+ an ADR if collection changes)
- Setup, scripts or env vars → `docs/development.md`, the relevant `.env.example`, `README.md` if it's in quick start
- Deployment, CI, secrets, infrastructure → `docs/deployment.md`
- Architecture or a significant trade-off → `docs/architecture.md`, and an ADR only if it's hard to
  reverse (below)
- What counts as coding time, or anti-inflation rules → `docs/tracking.md`
- Anything visual: colours, type, Ember, badges, charts → `docs/brand.md` (+ tokens in `apps/web/src/app/globals.css`)
- Something measured for performance → its row in `docs/performance.md` → Current numbers
- Rules for contributors or agents → `AGENTS.md` (code rules) or this file (workflow)

- **Keep the docs true.** `AGENTS.md`, `CLAUDE.md`, `README.md` and `docs/` describe the project
  as it is now. Fix sentences your change made false in the same change; fix unrelated stale docs
  in a separate `docs:` change.
- Short sentences, active voice; show a real command rather than describing it. Every command must
  work copy-pasted from the repo root. Explain _why_ when a rule isn't obvious.
- **ADRs are for decisions that are hard to reverse:** the data model, privacy promises,
  architecture, security. Everything else goes in the PR description. A new one copies
  `docs/adr/TEMPLATE.md` (Context, Decisions, Why; one page; an Area from the index), is never
  rewritten after acceptance (supersede it with a new one, delete the old one, and add it to the
  index's Replaced table), and gets a row in `docs/adr/README.md`.
- **Generated docs are never edited by hand.** Text between `<!-- generated:… -->` markers in
  `docs/api.md` and `docs/data-model.md` comes from the code; change the code and run
  `pnpm docs:gen`. `pnpm lint:ci` fails while they're out of date.
- **No dated logs or changelogs in `docs/`.** History lives in PRs and git; docs say what is true
  now (`performance.md` keeps current numbers only). The extension's `CHANGELOG.md` is the
  exception: users read it in the Marketplace.
- **Never create archive folders.** Delete; git has the history.

## CI/CD

- `.github/workflows/ci.yml` (lint:ci, build, typecheck, tests on Postgres, scripts' tests, the
  `.vsix` package and check, the API Docker image) must stay green; local-only passes are bugs.
- Never bypass checks: no `--no-verify`, disabled jobs or tests, or `continue-on-error` on required
  steps.
- Workflow changes need the user's approval. Minimal `permissions:`; pin actions to a major
  version (a commit SHA outside `actions/*` and `docker/*`); never echo secrets.
- Secrets live in GitHub Environments; each new one is documented in `docs/deployment.md` (name,
  purpose, where set).
- Deploys only from `main` after CI (`deploy-api.yml` for the API image, Vercel for web). No manual
  or branch deploys.
- Migrations are rollback-safe: the previous API must work on the new schema (expand → migrate →
  contract; new columns nullable or defaulted; drop only in a later release).
- Docker image: slim, `USER node`, repo-root context. After build changes, check
  `pnpm deploy --filter @forkyou/api --prod --legacy <dir>` still yields `dist/`, `drizzle/` and
  production `node_modules`.

## Git and pull requests

- Never commit to `main`. Branches: `feat/…`, `fix/…`, `docs/…`, `chore/…`, `refactor/…`.
- Conventional Commits (`feat(api): add presence heartbeat`); scopes `api`, `web`, `shared`, `ci`,
  `docs`. Breaking contract changes get `!` and a `BREAKING CHANGE:` footer. Messages explain why.
- **Every commit checks `AGENTS.md` and `CLAUDE.md`:** if it adds or changes a command, path, rule,
  pattern, env var or workflow they describe (or should), update them in that commit.
- Fill in `.github/pull_request_template.md`; keep PRs under about 400 changed lines excluding
  generated files.
- Commit, push, open PRs and merge only on the user's "Ship #N?" yes (Workflow step 8); release only
  when they ask. Never force-push shared branches or rewrite published history.
- Never commit `dist/`, `.next/`, `.turbo/`, `.env*` (except `.env.example`), editor or OS files.

## Code quality

- Match the surrounding code. Prefer deleting code; no dead or commented-out code or unused
  exports.
- No `TODO` without a linked issue, no leftover `console.log`. Intentional logs are
  `console.error`/`console.warn` with context and no secrets or personal data.
- Handle errors at the boundary with the standard envelope; never swallow them.
- Accessibility and both colour schemes are requirements for any UI change.
- No N+1 queries (`apps/api/test/query-budgets.test.ts` guards the busiest endpoints); indexes
  match real queries. Measure before optimising and record it in the PR or ADR.

## Local environment notes

- Tests need Postgres (`pg_isready`, or `docker compose up -d postgres`). If it's down, say so;
  never skip tests.
- **Work in the main checkout, on a branch.** The user's `pnpm dev` runs from it, so they see each
  change live. A branch with a new migration breaks their API until they run `pnpm db:migrate`: say
  so before switching to it.
- **Never run `next build` there** while `pnpm dev` runs: both write `apps/web/.next`. CI builds
  every PR.
- **Agents work there too.** The `reviewer` reads the diff and runs tests, which use
  `forkyou_v2_test`, never the dev database (one test run at a time: they empty its tables). The
  `design-critic` looks at the running app on :3000.
- **Each agent has its own dev account** and writes only as it: `agent-main` (the main session) and
  `agent-critic` (the `design-critic`), logins in `.agent-main-session` and `.agent-critic-session`
  (gitignored). Never act as the user or the demo users. `db:seed` creates them;
  `pnpm --filter @forkyou/api db:reset-agent <name>` starts one over (docs/development.md → Agent
  logins).
