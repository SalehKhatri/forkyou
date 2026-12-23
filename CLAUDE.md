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
  (`scripts/git/check-private.mjs`; docs/development.md → Commit hooks). Never `--no-verify`.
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
7. **Review** with the agents the changed paths call for, then the `ship-check` skill (Agents,
   below).
8. **One checkpoint: "Ship #N?"** Tell the user in at most 5 bullets what changed, how it was
   checked, what the reviews found (and any call you made between agents that disagreed), the
   issues it will close, with the PR link, and ask once. A yes covers the commit, push, PR, a
   squash merge after CI is green, closing the listed issues and ticking them on the launch plan
   #67.
9. **After merging,** run the `track` skill (closes the listed issues, ticks #67, says what's
   next).
10. **Report honestly.** Say what you ran and what happened, including failures, skips and what
    couldn't run (e.g. Postgres down). Never claim tests pass without running them.

**The workflow itself changes only between issues:** in one docs PR, from a written proposal the
user approved. Never in the middle of an issue.

Ask the user before: a non-additive contract change, a new dependency, env var or secret, CI/CD
changes, deleting data or migrations, or reversing an ADR.

## Agents

Which reviews a change gets is decided by the paths it touches, not by judgement:
`node scripts/checks/reviews-needed.mjs` prints them (its rules are the source; a file whose diff
only changes comments needs just the reviewer; with `--body` it checks the PR's Review section too).

| Agent                | Owns while it runs              | Blocks   |
| -------------------- | ------------------------------- | -------- |
| `reviewer`           | The test database               | Shipping |
| `design-critic`      | The browser, :3000, its account | Shipping |
| `ship-check` (skill) | Nothing                         | Shipping |

**Speed (`perf-bench`).** It's a script, not an agent: when `reviews-needed.mjs` lists
`perf-bench`, the main session runs `pnpm perf:bench` before the reviews start (about 17 min; it
owns Docker while it runs) and puts the `docs/performance.md` rows it prints in the change, with
`#PR` replaced by the PR's number once it's open. It investigates by hand
(`explain (analyze, buffers)`) only when the verdict is **Slower, acceptable** or an endpoint isn't
measured (exit 2), and says what it found in the PR. **Slower, needs work** stops: ask the user.
**Failed** (exit 1: a non-2xx response, a stall such as the machine sleeping, unexpected data, or
something left over) is never a verdict: fix the cause and run it again. A later fix reruns it only
if the fix touches a path `reviews-needed.mjs` lists `perf-bench` for.

**Order.** `pnpm perf:bench` first, when it's needed. Then `reviewer` and `design-critic` start
together. While they run, the main session makes no edits, runs no tests and doesn't drive the
browser: they read the checkout, the test database and :3000. Never change an agent's scope
mid-run.

**Snapshot.** Reviews run before anything is committed, so `HEAD` doesn't name the change. Stage
the change's files and record the tree instead: `git add <files> && git write-tree`. The agent
reviews `git diff --cached main` at that tree; after fixes, `git add` them and
`git diff --cached <tree>` shows only the fix.

**Brief.** Each agent gets the whole brief, as it knows nothing else:

```text
Target: branch <name>, snapshot <tree> (or "re-check: git diff --cached <tree>, blockers <list>").
Issue: #N. Its "Done when" checks: <each check and how it was run>.
Design: <spec link or screenshot paths> (UI only).
Report: <scratchpad>/<agent>-<branch>.md. Terse: verdict, one line per finding, the path.
Out of scope: <what the table gives other agents, e.g. "no browser" for reviewer>.
```

**After findings.** A blocker (`design-critic`'s "must fix") is fixed, then re-checked only by
the agent that found it, on the fix's diff only. Should-fix and nits are fixed or noted, with no
re-run. At most two re-checks per agent; if a blocker is still open after the second, ask the
user. If agents disagree, the main session picks, says why in the PR, and flags it in
"Ship #N?".

**Reports.** Agents write their full report to a scratchpad file and return the verdict, one line
per finding and the file's path. The PR's **Review** section has a line for each of `reviewer`,
`design-critic`, `perf-bench` and `ship-check`: its verdict (for `perf-bench`, the script's), or
"not needed because …". Then each finding and its outcome. It's public: no private details, security problems only once fixed.

**Accounts.** Each agent writes to the dev database only as its own account: `agent-main` (the main
session) and `agent-critic` (the `design-critic`), logins in `.agent-main-session` and
`.agent-critic-session` (gitignored). Never as the user or the demo users. `db:seed` creates them;
`pnpm --filter @forkyou/api db:reset-agent <name>` starts one over (docs/development.md → Agent
logins).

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
- Something measured about this workflow (review times, rounds, asks) → its row in
  `docs/workflow-metrics.md` → Current numbers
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
  index's Replaced table). `pnpm docs:gen` writes the Active table; `pnpm docs:check` fails on a
  comment or doc citing a replaced number (`node scripts/docs/adr.mjs --fix` rewrites them).
- **Generated docs are never edited by hand.** Text between `<!-- generated:… -->` markers in
  `docs/api.md`, `docs/data-model.md` and `docs/adr/README.md` comes from the code; change the code and run
  `pnpm docs:gen`. `pnpm lint:ci` fails while they're out of date.
- **No dated logs or changelogs in `docs/`.** History lives in PRs and git; docs say what is true
  now (`performance.md` keeps current numbers only). The extension's `CHANGELOG.md` is the
  exception: users read it in the Marketplace.
- **Never create archive folders.** Delete; git has the history.

## CI/CD

- `.github/workflows/ci.yml` (lint:ci, build, typecheck, tests on Postgres, scripts' tests, the
  `.vsix` package and check, the API Docker image) and `pr.yml` (title, branch, nothing private in
  the diff, a size warning) must stay green; local-only passes are bugs.
- Never bypass checks: no `--no-verify`, or disabled jobs or tests.
- Workflow changes need the user's approval, and never echo secrets.
  `scripts/checks/check-workflows.mjs` (in `lint:ci`) checks the rest: `permissions:`, pinned
  actions, no `continue-on-error`, and every secret documented in `docs/deployment.md`.
- Grant only the permissions a job needs (the checker refuses only a missing block or
  `write-all`). Secrets live in GitHub Environments; each has its purpose and where it's set next
  to its name in `docs/deployment.md`.
- Deploys only from `main` after CI (`deploy-api.yml` for the API image, Vercel for web). No manual
  or branch deploys.
- Migrations are rollback-safe: the previous API must work on the new schema (expand → migrate →
  contract; new columns nullable or defaulted; drop only in a later release).
- Docker image: slim, `USER node`, repo-root context. After build changes, check
  `pnpm deploy --filter @forkyou/api --prod --legacy <dir>` still yields `dist/`, `drizzle/` and
  production `node_modules`.

## Git and pull requests

- Branch names, Conventional Commit titles and what may be committed are checked by
  `scripts/git/check-commit.mjs`, in the commit hooks and on each PR (`pr.yml`), and its errors say
  what to write. Breaking contract changes get `!` and a `BREAKING CHANGE:` footer. Messages
  explain why.
- **Every commit checks `AGENTS.md` and `CLAUDE.md`:** if it adds or changes a command, path, rule,
  pattern, env var or workflow they describe (or should), update them in that commit.
- Fill in `.github/pull_request_template.md`; keep PRs under about 400 changed lines excluding
  generated files (`pr.yml` warns past it).
- Commit, push, open PRs and merge only on the user's "Ship #N?" yes (Workflow step 8); release only
  when they ask. Never force-push shared branches or rewrite published history.

## Code quality

- Match the surrounding code. Prefer deleting code; no dead or commented-out code or unused
  exports.
- No `TODO` without a linked issue. Logs carry context and no secrets or personal data.
- Handle errors at the boundary with the standard envelope; never swallow them.
- Accessibility and both colour schemes are requirements for any UI change.
- No N+1 queries (`apps/api/test/query-budgets.test.ts` guards the busiest endpoints); indexes
  match real queries. Measure before optimising and record it in the PR or ADR.

## Local environment notes

- Each session starts with `scripts/dev/session-status.mjs`'s summary (branch, open PR and its CI,
  next issue): where the work stands comes from git and GitHub, not a note.
- Tests need Postgres (`pg_isready`, or `docker compose up -d postgres`). If it's down, say so;
  never skip tests.
- **Work in the main checkout, on a branch.** The user's `pnpm dev` runs from it, so they see each
  change live. A branch with a new migration breaks their API until they run `pnpm db:migrate`: say
  so before switching to it.
- **Never run `next build` there** while `pnpm dev` runs: both write `apps/web/.next`. CI builds
  every PR.
- **Agents work there too** (Agents, above). Tests use `forkyou_v2_test`, never the dev database,
  one run at a time: they empty its tables.
