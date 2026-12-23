---

name: ship-check
description: The last pass before a branch is pushed or a PR is opened. Confirms the local checks passed, finds docs the change made false, checks AGENTS.md and CLAUDE.md, confirms tests and the right reviews exist, and drafts the PR description from the template. Use when a change is done and about to be committed, pushed or opened as a PR, or when someone asks whether a branch is ready.
---

# ship-check

This skill checks what a change needs before it's public, in one pass, in order,
so nothing is half-done. Stop at the first failure, fix it (or tell the user), and run the skill
again. Report each step as passed, fixed or skipped, with the reason for a skip.

## 1. The branch

```bash
git status --short                                  # anything uncommitted that belongs in it?
node scripts/git/check-commit.mjs --size main       # roughly under 400 changed lines
```

The branch name and commit titles are checked by the hooks and `pr.yml`
(`scripts/git/check-commit.mjs`); check the PR's title the same way before opening it:
`node scripts/git/check-commit.mjs --title "<title>"`.

Every later step checks the whole change: `git diff main` (the commits and the uncommitted work
together; add `--cached` for only what's staged), not just `main...HEAD`, which misses work that
isn't committed yet. One concern per branch. If the diff mixes a feature with a refactor or a
drive-by fix, say so and suggest the split.

## 2. The local checks passed

CI runs everything again, builds included, so don't build here. Confirm that `pnpm lint:ci`,
`pnpm typecheck`, `pnpm test` (review-flow step 5) and, when `scripts/`, `biome/` or
`.claude/skills/` changed, `pnpm test:scripts` passed on the current state of the branch. If
anything changed since they last ran, run them again. If Postgres is down, say so; never skip
the tests.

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

Docs change in the same change as the code. Walk this table against the changed files:

| The change touches                                      | Update                                                                              |
| ------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| A request/response shape, endpoint, limit or error code | `docs/api.md` (+ `packages/shared`, then `pnpm docs:gen`)                           |
| The database schema                                     | `docs/data-model.md` + a generated migration, then `pnpm docs:gen`                  |
| Extension behaviour or what is collected                | `docs/extensions.md` (+ an ADR if collection changes); `version` and `CHANGELOG.md` |
| Setup, scripts or env vars                              | `docs/development.md`, the relevant `.env.example`, `README.md` if in quick start   |
| Deployment, CI, secrets, infrastructure                 | `docs/deployment.md`                                                                |
| Architecture or a significant trade-off                 | `docs/architecture.md`; an ADR only if hard to reverse (`docs/adr/README.md`)       |
| What counts as coding time, anti-inflation rules        | `docs/tracking.md`                                                                  |
| Anything visual: colours, type, Ember, badges, charts   | `docs/brand.md` (+ tokens in `apps/web/src/app/globals.css`)                        |
| Something measured for performance                      | its row in `docs/performance.md` → Current numbers                                  |
| Something measured about the workflow                   | its row in `docs/workflow-metrics.md` → Current numbers                             |
| Rules for contributors or agents                        | `AGENTS.md` (code), `CLAUDE.md` (workflow) or a skill                               |

Then hunt for sentences the change made false:

```bash
git diff main --stat -- docs AGENTS.md CLAUDE.md README.md   # what docs already changed
git diff main | grep '^-' | grep -oE '[A-Za-z_./-]{6,}' | sort -u   # removed names, paths
```

Grep `docs/`, `AGENTS.md`, `CLAUDE.md`, `README.md` and `.env.example` for each removed or renamed
command, path, component, env var or endpoint. Every command the docs show must still work from
the repo root.

## 5. AGENTS.md and CLAUDE.md

Does this change add or alter a command, path, rule, pattern, env var or workflow that either
file, or a skill, describes or should describe? If so, update them in this change.
Most changes won't need it; say which way you decided.

## 6. Reviews

`node scripts/checks/reviews-needed.mjs` says which agents the changed paths need, and
`node scripts/checks/reviews-needed.mjs --body "$T/pr-body.md"` fails if the draft's Review
section calls a needed one "not needed" or leaves one out. Check each one reviewed
the current snapshot (`git diff --cached <tree>` shows nothing it hasn't seen, beyond fixes for
should-fix and nits) and that every blocker was fixed and re-checked. If one is missing, start it
now with the brief in review-flow step 6. When `perf-bench` is listed, `pnpm perf:bench`
ran on the snapshot the reviews saw, or again after a fix to a path it's listed for: its verdict
goes on the Review line, and the `docs/performance.md` rows it printed are in the diff, with the
PR's number for `#PR`. Show the user each verdict, each finding with what was done about it, and
the report file's path.

## 7. Nothing private

The commit hooks check each commit's added lines and message. Check the whole branch once more,
and the PR description before it's posted:

```bash
T=$(mktemp -d)
git log main..HEAD --format=%B > "$T/msgs" && node scripts/git/check-private.mjs --message "$T/msgs"
node scripts/git/check-private.mjs --message "$T/pr-body.md" # the draft from step 8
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
