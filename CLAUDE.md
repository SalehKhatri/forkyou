# CLAUDE.md

@AGENTS.md

How to work in this repo; AGENTS.md has the code rules. Take every issue from start to merge with
the `review-flow` skill.

## Where a new rule goes

When the user corrects you or a new rule comes up, put it in the first place that can hold it,
and say where it went:

1. Deny rule (`.claude/settings.json`): anything that can't be undone.
2. Lint rule (`biome/`): a code pattern to ban or require.
3. Test: a behaviour that must hold.
4. Script or CI check (`scripts/checks/`, `pr.yml`): repo-wide facts (files, docs, commits,
   dependencies).
5. Hook: something that must run at a set moment (session start, before stop, on commit).
6. Skill: a procedure with steps.
7. CLAUDE.md or AGENTS.md: judgment only, one plain sentence with its why.
8. Memory: the user's personal preferences only (reply style, how they like to work). Never
   project rules: subagents and other contributors can't see memory.

Text (7 and 8) is the last resort: when a rule lands there, say why 1 to 6 couldn't hold it.

## Open source

Everything committed (code, tests, docs, messages, history) is public and permanent.

- No secrets: use placeholders (`fy_example`, `postgres://localhost:5432/forkyou_v2`). If one was
  committed, stop and tell the user: it must be rotated, because history keeps it.
- Don't read `.env` files: they hold real secrets, and what you read can end up in output.
- No real people's data (made-up users: `ada`, `linus`, `demo`) and no private context (internal
  hosts, private dashboards, personal emails, local paths). Domains: `forkyou.dev`, `example.com`.
- Privacy promises are public (`docs/extensions.md` → Privacy): collecting anything new needs an
  ADR and docs first, and is opt-in. Never log API keys, session tokens or request bodies.
- Security issues go to the user privately, never in commits, issues or PR titles until fixed:
  anything pushed is public at once.
- Write for strangers: code, errors, docs and messages must make sense without this conversation.

## Environment

- Work in the main checkout, on a branch: the user's `pnpm dev` runs from it and shows each change
  live.
- Never run `next build`, `pnpm build` or `pnpm check` there: they write `apps/web/.next` under the
  running dev server and break it. CI builds every PR.
- A branch with a new migration breaks the user's dev API until they run `pnpm db:migrate`: say so
  before switching to it.
- Write to the dev database only as your own account, `agent-main` (or `agent-critic` for the
  design critic), never as the user or the demo users. `agent-staff`, an admin, is for looking at
  `/admin` only: a staff action on someone else's account survives its reset. Logins are in
  `.<name>-session`; `pnpm --filter @forkyou/api db:reset-agent <name>` starts one over.
- Never `--no-verify`, force-push, `git reset --hard`, `git clean`, discard uncommitted changes or
  drop a stash: they skip the secret check or destroy work that can't be recovered.

## Issues and shipping

- Done means the issue's "Done when" checks pass, run as tests or measurements.
- One checkpoint per issue, "Ship #N?": a yes covers the commit, push, PR, squash merge after CI
  is green, closing the listed issues and ticking them on the launch plan #67. A release needs its
  own ask.
- Ask first before a non-additive contract change, a new dependency, env var or secret, a CI/CD
  change, deleting data or migrations, or reversing an ADR: each is hard to undo or reaches users.
- The workflow changes only between issues, in one docs PR from a proposal the user approved: a
  rule changed mid-issue applies to half the work.
- Proposals and audits go in the scratchpad, never `docs/`: docs say what's true now.

## Comments

Keep a comment only for a surprise to the caller, a trap or race, a non-obvious choice, or a
`biome-ignore` reason: the code says the rest, and a stale comment misleads.
