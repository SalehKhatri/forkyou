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

1. **Understand first.** Read the relevant code, `docs/architecture.md` and ADRs. Follow existing
   patterns; never add a second way of doing something.
2. **Plan non-trivial work** (approach, files, contract/schema/doc changes) and agree on it first.
3. **Bugs start with a failing test,** which stays as a regression guard.
4. **Small, focused changes.** One concern; no drive-by refactors, reformatting or renames
   (suggest them separately).
5. **Verify.** `pnpm check`, and `pnpm lint:ci` before pushing.
   - **UI changes:** run the app (`pnpm dev`, seeded) and use the `verify-ui` skill: both themes,
     phone to desktop, changed interactions by hand (shared components are on `/dev/ui`). `next
build` and `pnpm dev` both write `apps/web/.next`: stop the dev server first. Before showing a
     draft, run the `design-critic` agent, passing the design to match if any.
   - **Queries, ingestion, presence, stats or the leaderboard:** measure with the `perf-bench`
     agent; it drafts the `docs/performance.md` entry.
6. **Review.** Beyond a small fix, run the `reviewer` agent on the branch, then the `ship-check`
   skill. Agents write their full report to a scratchpad file and return the verdict, one line
   per finding and the file's path. So:
   - show the user the verdict, each finding with its outcome, and the report's path;
   - add a **Review** section to the PR: each agent's verdict, each finding and its outcome (fixed,
     or why not). It's public: no private details, security problems only once fixed.
   - Every agent brief asks for terse output: important information only.
7. **After merging,** run the `track` skill (closes issues, ticks the launch plan #67, says what's
   next).
8. **Report honestly.** Say what you ran and what happened, including failures, skips and what
   couldn't run (e.g. Postgres down). Never claim tests pass without running them.

Ask the user before: a non-additive contract change, a new dependency, env var or secret, CI/CD
changes, deleting data or migrations, or reversing an ADR.

### Working without the user

Agents working for the maintainer keep going while they're away. The user is needed only for
decisions, so a question never stops the queue:

- **Do without asking:** branch, commit, push, open the PR, fix review findings, rebase, and take
  the next issue in the agreed order.
- **Merge without asking** a routine fix: a bug fix or UI polish whose CI is green and whose
  `reviewer` verdict is "Ready" (after its findings are fixed), with no contract, schema or
  migration, privacy, ADR, dependency, env var, secret or CI change. Use
  `gh pr merge --auto --squash`: the `main` ruleset already requires a PR, the CI and Docker
  checks, and squash merges, with no bypass.
- **Everything else is a decision:** the list above, `question` issues, anything that changes a
  public promise, deploys and releases. Ask once, clearly enough to answer from a phone (the user
  may be on Remote Control), leave that issue's PR open, and move to the next issue.
- Security problems still go to the user privately, never into an issue or PR.

## Documentation

Docs change in the same change as the code:

- A request/response shape, endpoint, limit or error code → `docs/api.md` (+ `packages/shared`)
- The database schema → `docs/data-model.md` + a generated migration
- Extension behaviour or what is collected → `docs/extensions.md` (+ an ADR if collection changes)
- Setup, scripts or env vars → `docs/development.md`, the relevant `.env.example`, `README.md` if it's in quick start
- Deployment, CI, secrets, infrastructure → `docs/deployment.md`
- Architecture or a significant trade-off → `docs/architecture.md` and a new ADR in `docs/adr/`
- What counts as coding time, or anti-inflation rules → `docs/tracking.md`
- Anything visual: colours, type, Ember, badges, charts → `docs/brand.md` (+ tokens in `apps/web/src/app/globals.css`)
- Something measured for performance → `docs/performance.md`
- Rules for contributors or agents → `AGENTS.md` (code rules) or this file (workflow)

- **Keep the docs true.** `AGENTS.md`, `CLAUDE.md`, `README.md` and `docs/` describe the project
  as it is now. Fix sentences your change made false in the same change; fix unrelated stale docs
  in a separate `docs:` change.
- Short sentences, active voice; show a real command rather than describing it. Every command must
  work copy-pasted from the repo root. Explain _why_ when a rule isn't obvious.
- ADRs: `docs/adr/NNNN-kebab-title.md`, Context / Decision / Consequences, never rewritten after
  acceptance (supersede with a new one).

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
- Commit, push and open PRs as Workflow → _Working without the user_ says; release only when the
  user asks. Never force-push shared branches or rewrite published history.
- Never commit `dist/`, `.next/`, `.turbo/`, `.env*` (except `.env.example`), editor or OS files.

## Code quality

- Match the surrounding code. Prefer deleting code; no dead or commented-out code or unused
  exports.
- No `TODO` without a linked issue, no leftover `console.log`. Intentional logs are
  `console.error`/`console.warn` with context and no secrets or personal data.
- Handle errors at the boundary with the standard envelope; never swallow them.
- Accessibility and both colour schemes are requirements for any UI change.
- No N+1 queries; indexes match real queries. Measure before optimising and record it in the PR or
  ADR.

## Local environment notes

- Tests need Postgres (`pg_isready`, or `docker compose up -d postgres`). If it's down, say so;
  never skip tests.
- **Work in a worktree:** `node scripts/worktree.mjs <branch>`. The user's `pnpm dev` runs from the
  main checkout on their dev database, so switching branches there runs unmerged code (a new
  migration breaks their API until they migrate; ask first). The worktree has its own `.next` and
  test database, so builds, a second `next dev` and parallel agent test runs are safe. Pass its path
  to every agent; remove it when the branch merges. Exception: when the user is watching and asks
  to see edits in their own checkout, work there on a branch, but never run `next build` there (it
  breaks their running `next dev`): lint, typecheck and test, and leave the build to a worktree or
  CI.
- **A branch's UI:** `node scripts/worktree.mjs <branch> --preview` seeds a preview database and
  prints the commands to start its API and web app, plus a session file. Never point a branch's
  servers at its test database (tests empty it) or the user's dev database.
