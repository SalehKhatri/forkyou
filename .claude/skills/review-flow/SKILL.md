---

name: review-flow
description: The steps for one issue from start to merge: understand, "Done when" as checks, plan, failing test first, verify, perf:bench, the reviewer and design-critic agents, ship-check, the one "Ship #N?" checkpoint, merge and track. Use for every issue from start to merge, and when asked how a change gets reviewed or what the next step is.
---

# review-flow

One issue, one branch, one session. Start a fresh session for each PR; if one has to continue
after a merge or a review round, `/compact` first: every call rereads the whole context.

## 1. Understand

Besides the code, read `docs/architecture.md` and the ADR index (`docs/adr/README.md`), then only
the ADRs for the area you touch. Follow existing patterns; never add a second way of doing
something.

## 2. "Done when" as checks

Before coding, turn the issue's "Done when" into tests or measurements ("card height equal on day,
week and month at 360 and 1280 px"). They go in the PR's "How it was tested".

## 3. Agree the plan

For non-trivial work, agree the approach, files and any contract, schema or doc changes with the
user before coding.

## 4. Build

- A bug starts with a failing test, which stays as the regression guard.
- One concern: no drive-by refactors, reformatting or renames; suggest them separately.
- UI: build what the agreed design shows, element by element, and note every deviation for the
  summary. `docs/brand.md` → Pages has the taste rules. Look at it with `verify-ui`.

## 5. Verify

`pnpm lint:ci`, `pnpm typecheck` and `pnpm test`, and `pnpm test:scripts` when `scripts/`,
`biome/` or `.claude/skills/` changed. Run every "Done when" check. A fix that hasn't passed its
own checks isn't ready for review.

## 6. Review

`node scripts/checks/reviews-needed.mjs` prints the reviews the changed paths need: `reviewer`,
`design-critic`, `perf-bench`, `ship-check`. Its rules decide, not judgement.

| Agent           | Owns while it runs              |
| --------------- | ------------------------------- |
| `reviewer`      | The test database               |
| `design-critic` | The browser, :3000, its account |

**perf:bench first, when listed.** It's a script (about 17 min; it owns Docker):
`pnpm perf:bench`. Put the `docs/performance.md` rows it prints in the change, with `#PR` replaced
once the PR is open.

- **Faster / Same:** go on.
- **Slower, acceptable**, or an endpoint isn't measured (exit 2): investigate by hand
  (`explain (analyze, buffers)`) and say what you found in the PR.
- **Slower, needs work:** stop and ask the user.
- **Failed** (exit 1: a non-2xx, a stall such as the machine sleeping, unexpected data, something
  left over) is never a verdict: fix the cause and run it again.

A later fix reruns it only if it touches a path `reviews-needed.mjs` lists `perf-bench` for.

**Snapshot.** Reviews run before the commit, so `HEAD` doesn't name the change. Stage the files and
record the tree: `git add <files> && git write-tree`. Agents review `git diff --cached main` at that
tree; after fixes, `git add` them and `git diff --cached <tree>` shows only the fix.

**Start `reviewer` and `design-critic` together.** While they run, make no edits, run no tests and
don't drive the browser: they read the checkout, the test database and :3000. Never change an
agent's scope mid-run. Each gets this whole brief, since it knows nothing else:

```text
Target: branch <name>, snapshot <tree> (or "re-check: git diff --cached <tree>, blockers <list>").
Issue: #N. Its "Done when" checks: <each check and how it was run>.
Design: <spec link or screenshot paths> (UI only).
Report: <scratchpad>/<agent>-<branch>.md. Terse: verdict, one line per finding, the path.
Out of scope: <what the other agent owns, e.g. "no browser" for reviewer>.
```

**After findings.** A blocker (the critic's "must fix") is fixed, then re-checked only by the agent
that found it, on the fix's diff only. Should-fix and nits are fixed or noted, with no re-run. At
most two re-checks per agent; a blocker still open after the second goes to the user. If agents
disagree, you pick, say why in the PR and flag it at "Ship #N?".

**Reports.** Agents write the full report to the scratchpad and return the verdict, one line per
finding and the path; show the user that, not the report. The PR's **Review** section has a line
for each of `reviewer`, `design-critic`, `perf-bench` and `ship-check`: its verdict, or "not
needed because …", then each finding and its outcome. It's public: no private details, security
problems only once fixed. `reviews-needed.mjs --body <file>` checks it.

## 7. ship-check

Run the `ship-check` skill: docs, tests, nothing private, the PR description.

## 8. "Ship #N?"

In a message the user can read at a glance: what changed, how it was checked, what the reviews
found (and any call between agents that disagreed), the issues it closes. Ask once. A yes covers
the commit, push, PR, squash merge once CI is green, closing the listed issues
and ticking them on #67.

Wait for CI in the background (`run_in_background`), not a foreground polling loop.

## 9. After merging

Run the `track` skill: it closes the listed issues, ticks #67 and says what's next.
