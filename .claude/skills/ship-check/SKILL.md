---

name: ship-check
description: The last pass before a branch is pushed or a PR is opened. Runs the checks CI runs, finds docs the change made false, checks AGENTS.md and CLAUDE.md, confirms tests and the right reviews exist, and drafts the PR description from the template. Use when a change is done and about to be committed, pushed or opened as a PR, or when someone asks whether a branch is ready.
---

# ship-check

CLAUDE.md lists what a change needs before it's public. This skill does it in one pass, in order,
so nothing is half-done. Stop at the first failure, fix it (or tell the user), and run the skill
again. Report each step as passed, fixed or skipped, with the reason for a skip.

## 1. The branch

```bash
git branch --show-current        # never main; feat/ fix/ docs/ chore/ refactor/
git status --short               # anything uncommitted that belongs in the change?
git diff --stat main             # commits and uncommitted work together; roughly under 400
                                 # changed lines, excluding generated files
git log main..HEAD --format='%s' # Conventional Commits: type(scope): summary
```

Every later step checks the whole change: `git diff main` (the commits and the uncommitted work
together; add `--cached` for only what's staged), not just `main...HEAD`, which misses work that
isn't committed yet. One concern per branch. If the diff mixes a feature with a refactor or a drive-by fix, say so and
suggest the split.

## 2. The checks CI runs

```bash
pnpm lint:ci                      # Biome, formatting included, Markdown too
pnpm typecheck
pnpm test                         # needs Postgres: pg_isready -h localhost -p 5432
pnpm test:scripts
```

When the change touches `extensions/`, also package the extension and check it, as CI does:
`pnpm --filter forkyou package && pnpm --filter forkyou check:package`. CI also builds both
Docker images: when the change touches a Dockerfile, dependencies (`package.json`,
`pnpm-lock.yaml`) or `packages/shared`, build the affected one from the repo root
(`docker build -f apps/api/Dockerfile .`, `docker build -f apps/web/Dockerfile .`).

Then `pnpm build`, but only if the user's dev server isn't running
(`lsof -iTCP:3000 -sTCP:LISTEN`): `next build` and `pnpm dev` both write `apps/web/.next`. If it
is running, say the build was left to CI. If Postgres is down, say so; never skip the tests.

After `packages/shared` changed, its consumers test against its `dist`: turbo builds it first,
but a filtered run needs `pnpm --filter @forkyou/shared build`.

## 3. Tests cover the change

List the changed source files (`git diff --name-only main`) and find the test for each:

- API services and endpoints: `apps/api/test/*.test.ts`, with the failure paths (401, 400, 404,
  each rejection reason), not only success.
- Pure helpers and web libraries: `*.test.ts` beside them; web components: `*.test.tsx` beside
  them.
- A bug fix: a regression test that fails without the fix.

A changed file with no test that exercises the change is a gap: write the test or name it to the
user.

## 4. Docs still true

Walk the table in CLAUDE.md → Documentation against the changed files. Then hunt for sentences
the change made false:

```bash
git diff main --stat -- docs AGENTS.md CLAUDE.md README.md   # what docs already changed
git diff main | grep '^-' | grep -oE '[A-Za-z_./-]{6,}' | sort -u   # removed names, paths
```

Grep `docs/`, `AGENTS.md`, `CLAUDE.md`, `README.md` and `.env.example` for each removed or renamed
command, path, component, env var or endpoint. Every command the docs show must still work from
the repo root.

Also: a contract change in `packages/shared` is additive and in `docs/api.md`; a schema change has
a generated migration and `docs/data-model.md`; a measured change updates its rows in
`docs/performance.md` → Current numbers; a visual change follows (or updates) `docs/brand.md`; an
extension change bumps `version` and adds a `CHANGELOG.md` entry; a significant trade-off has an
ADR.

## 5. AGENTS.md and CLAUDE.md

Ask the question CLAUDE.md asks of every commit: did this add or change a command, path, rule,
pattern, env var or workflow that either file describes or should describe? If so, update them in
this change. Most changes won't need it; say which way you decided.

## 6. Reviews

- **`reviewer` agent:** needed for anything beyond a small fix (CLAUDE.md → Workflow step 7).
- **`design-critic` agent:** needed for any change under `apps/web` that changes what people see.
- **`perf-bench` agent:** needed when the change touches a query, ingestion, presence, stats or
  the leaderboard.

If one is needed and hasn't run on the current state of the branch, run it now. Show the user its
verdict, each finding with what was done about it, and the report file's path.

## 7. Nothing private

The commit hooks check each commit's added lines and message. Check the whole branch once more,
and the PR description before it's posted:

```bash
T=$(mktemp -d)
git log main..HEAD --format=%B > "$T/msgs" && node scripts/check-private.mjs --message "$T/msgs"
node scripts/check-private.mjs --message "$T/pr-body.md"     # the draft from step 8
```

Read the diff's added lines yourself too: no secrets, real people's data, internal hosts or
machine paths, and no description of an unfixed security problem.

## 8. The PR description

Draft it from `.github/pull_request_template.md` in `"$T/pr-body.md"`:

- **What & why:** one or two sentences, with `Closes #N` for each issue the PR finishes (so the
  `track` skill and GitHub close it on merge) or `Part of #N` when it doesn't finish it.
- **How it was tested:** the tests added, the commands run and what they printed, the pages
  looked at.
- **Review:** each agent's verdict, and every finding with its outcome (fixed, or why not). Leave
  out private details.
- **Checklist:** tick only what's true.
- End with the attribution line the session asks for.

Show the draft to the user. Commit, push or open the PR only when they've asked for it.
