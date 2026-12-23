## What & why

<!-- One or two sentences. Link the issue if there is one. -->

## How it was tested

<!-- The issue's "Done when" checks (tests or measurements) and their results; manual checks. -->

## Review

- **reviewer:** <!-- verdict, or "not needed because …" -->
- **design-critic:** <!-- verdict, or "not needed because …" (e.g. nothing people see changed) -->
- **perf-bench:** <!-- `pnpm perf:bench` verdict, or "not needed because …" -->
- **ship-check:** <!-- result, or "not needed because …" -->

<!-- Then each finding and its outcome: fixed, or why not (the review-flow skill, step 6).
Leave out private details and unfixed security problems. -->

## Checklist

- [ ] `pnpm lint:ci`, `pnpm typecheck` and `pnpm test` pass locally; CI builds
- [ ] Wire contract changes are made in `packages/shared` and documented in `docs/api.md`
- [ ] Schema changes include a generated migration (`pnpm db:generate`), not a hand-edited one
- [ ] Docs updated if behaviour, setup or deployment changed
