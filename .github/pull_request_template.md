## What & why

<!-- One or two sentences. Link the issue if there is one. -->

## How it was tested

<!-- Tests added/updated; manual checks. -->

## Review

<!-- Each review agent's verdict (reviewer, and design-critic or perf-bench when they ran), and
each finding with its outcome: fixed, or why not (CLAUDE.md → Workflow step 6).
Leave out private details and unfixed security problems. Small fixes can write "Not reviewed: small fix". -->

## Checklist

- [ ] `pnpm check` passes locally (lint, typecheck, test, build)
- [ ] Wire contract changes are made in `packages/shared` and documented in `docs/api.md`
- [ ] Schema changes include a generated migration (`pnpm db:generate`), not a hand-edited one
- [ ] Docs updated if behaviour, setup or deployment changed
