# Development

Set up with [README → Quick start](../README.md#quick-start): Docker to try the app, or Node, pnpm
and Postgres for day-to-day work. This file covers what comes after.

## Setup notes

- **Docker** runs the production images (`apps/api/Dockerfile`, `apps/web/Dockerfile`): no hot
  reload, and they rebuild only with `docker compose up --build`. Data lives in the `forkyou_pgdata`
  volume and survives `docker compose down` (add `-v` to delete it).
- Ports bind to `127.0.0.1` only. If one is taken (say, a native Postgres), set `POSTGRES_PORT`,
  `API_PORT` or `WEB_PORT` in a repo-root `.env`, with `GITHUB_CLIENT_ID` and `GITHUB_CLIENT_SECRET`
  to log in on the Docker stack.
- **Postgres in Docker, apps native:** `docker compose up -d postgres` creates `forkyou_v2` and
  `forkyou_v2_test`. Use the `forkyou:forkyou` URLs from `docker-compose.yml` in `apps/api/.env`.

### GitHub OAuth (for real login)

At <https://github.com/settings/developers> → **New OAuth App**, set the homepage to
`http://localhost:3000` and the callback to `http://localhost:3000/api/auth/github/callback` (via
the web proxy, so the cookie lands on the web origin). Put its id and secret in `apps/api/.env` and
restart `pnpm dev`. Without them, sign-in returns `503 oauth_unconfigured`.

### Testing without GitHub

`pnpm --filter @forkyou/api db:seed` creates demo users with a week of sessions and prints an API
key and a session cookie. Set the cookie in DevTools (Application → Cookies → `fy_session`) to
browse as `demo`; try the key with `curl -H "Authorization: Bearer fy_…" localhost:4000/v1/me`. To
see the staff pages (`/admin`, a 404 for anyone else), make `demo` (GitHub id `9000001`) a super
admin: add `SUPER_ADMIN_GITHUB_IDS=9000001` to `apps/api/.env` and restart `pnpm dev`.

## Everyday commands

Run from the repository root.

```bash
pnpm install          # install everything
pnpm dev              # api :4000 + web :3000
pnpm test             # needs Postgres; uses TEST_DATABASE_URL (default forkyou_v2_test)
pnpm lint:fix         # Biome: format + safe lint fixes
pnpm lint:ci          # what CI lints: formatting, generated docs current, workflows, comments, guide sizes
pnpm typecheck        # every package
pnpm test:scripts     # the repo scripts' tests, the lint rules' and the sweep's
pnpm check            # all of CI, build included: not in a checkout running pnpm dev
pnpm docs:gen         # regenerate the generated parts of docs/api.md, docs/data-model.md, the ADR index
pnpm db:generate      # a migration from schema.ts changes (never hand-write one)
pnpm db:migrate       # apply migrations to DATABASE_URL
pnpm --filter @forkyou/api db:seed             # demo users and agent accounts; prints demo's API key and cookie
pnpm --filter @forkyou/api db:reset-agent agent-critic  # start an agent's dev account over (new login file)
pnpm --filter @forkyou/api db:rebuild-rollups  # recompute daily_stats from coding_sessions
pnpm --filter @forkyou/api db:award-badges     # award the badges everyone's history earned
pnpm --filter forkyou package && pnpm --filter forkyou check:package  # build and check the .vsix
pnpm perf:bench [--full]  # main vs the working tree on a throwaway Docker stack (~17 min)
```

One package: `pnpm --filter @forkyou/api test`. One file:
`pnpm --filter @forkyou/api exec vitest run test/ingest.test.ts`. Also:

| Command                                           | Notes                                                                                   |
| ------------------------------------------------- | --------------------------------------------------------------------------------------- |
| `pnpm --filter @forkyou/api test:watch`           | API tests in watch mode                                                                 |
| `pnpm --filter @forkyou/api db:studio`            | Drizzle Studio (browse the DB)                                                          |
| `pnpm --filter @forkyou/api leaderboard list`     | Accounts hidden from the leaderboard (`hide`, `show` too)                               |
| `node apps/web/scripts/update-language-logos.mjs` | Recopy the language logos from Devicon (below)                                          |
| `node apps/web/scripts/update-card-fonts.mjs`     | Recopy the share cards' fonts from Google Fonts (below)                                 |
| `node scripts/checks/check-comments-only.mjs`     | Fails unless the change against `main` edits only comments (and generated doc sections) |

The repo's own scripts are in `scripts/`, by purpose: `checks/` (`lint:ci` and the review
checks), `git/` (the commit hooks and `pr.yml`), `docs/` (the doc generators), `perf/`
(`pnpm perf:bench`) and `dev/` (session status, the test database). Each test sits next to its
script; `scripts/repo-root.mjs` finds the repository root, so a script works from any folder.

### Language logos

`apps/web/public/languages/` holds the Devicon logos ForkYou shows, plus Devicon's MIT `LICENSE`.
They're copied in because the `devicon` package is 61 MB for 2,000+ icons. To add a language, add
its logo to `LOGOS` in `apps/web/scripts/update-language-logos.mjs`, point the language at it in
`apps/web/src/lib/languages.ts`, and run the script; a test fails if a named logo is missing. Biome
skips the folder (`biome.json` → `files.includes`) to keep Devicon's files as published.

### Share card fonts

`next/og` (ADR 0010) needs static TTF files, not `next/font`. `apps/web/assets/card-fonts/` holds
exactly the weights the cards use, with each family's SIL Open Font License. To add a weight, add it
to `FONTS` in both `apps/web/scripts/update-card-fonts.mjs` and
`apps/web/src/lib/share-assets.server.ts`, then run the script. `next.config.ts` →
`outputFileTracingIncludes` ships these files and the `public/` artwork with `/share/card`.

## Tests

A change without tests isn't done. How they're written:

- Every service rule, every endpoint's success and failure paths (401, 400, 404, each rejection
  reason), every bug fix (a regression test that failed first) and pure helpers.
- API tests run against real Postgres through `apps/api/test/helpers.ts` (`setupTestDb`,
  `makeApp`, `createUserWithKey`, `createUserWithSession`, `session()`); tables are truncated
  between cases.
- Unit tests sit next to the source (`*.test.ts`); web component tests next to the component
  (`*.test.tsx`, starting `// @vitest-environment jsdom`), querying by role and label.
- Deterministic: a fixed `NOW` and `deps.now`, no network (`fakeGithub()`), any order.
- Names state the behaviour; arrange, act, assert; exact values, not just status codes.

API tests (`apps/api/test/`) use
`TEST_DATABASE_URL`, else `forkyou_v2_test`
(`apps/api/test/database-url.ts`). Shared (`packages/shared/src/**/*.test.ts`) tests schema
rules; web
(`apps/web/src/**/*.test.ts(x)`) tests pure helpers and components in jsdom with Testing Library;
the extension's (`extensions/vscode/src/*.test.ts`) run without VS Code. `pnpm test` runs all of
those; `pnpm test:scripts` runs the repo scripts' and the `verify-ui` sweep's rules
(`scripts/*.test.mjs`, `.claude/skills/*/*.test.mjs`, Node's test runner).

## Commit hooks

`pnpm install` runs `git config core.hooksPath .githooks`, so every commit goes through
`scripts/git/check-commit.mjs` (not on `main`, a branch named `feat/…`, `fix/…`, `docs/…`,
`chore/…` or `refactor/…`, a Conventional Commit title, no build output or env files) and
`scripts/git/check-private.mjs`. It blocks added lines or messages that look like a secret (a
`fy_…` key, a GitHub token, a private key, a password in a non-local URL) or one of your private
details: the project is public, and a secret that reaches GitHub must be rotated, not just deleted.
List your details (handle, name, internal hostname; your git email is always checked) in
`.git/info/private-terms`, on your machine only, and text that is fine to publish in
`.git/info/private-allow`:

```bash
echo "Ada Lovelace" >> .git/info/private-terms
echo "github.com/ada/forkyou" >> .git/info/private-allow
```

The hooks need `node` on your PATH (git apps that don't load your shell may miss nvm). Never
`--no-verify`: if the hook is wrong, fix `scripts/git/check-private.mjs` and its tests.

## Checking UI changes

With `pnpm dev` running, the `verify-ui` sweep loads pages in headless Chrome in both themes at
phone, tablet and desktop widths, reports what's broken (console errors, sideways scrolling,
spilling text, unnamed controls, contrast, tap targets…) and screenshots each
([`SKILL.md`](../.claude/skills/verify-ui/SKILL.md) has the full checklist):

```bash
node .claude/skills/verify-ui/sweep.mjs --pages '/,/leaderboard' --session-file .agent-main-session
```

Driving dialogs and forms by hand needs the [Playwright MCP
server](https://github.com/microsoft/playwright-mcp) (Apache-2.0, not a project dependency): `claude
mcp add --scope user playwright -- npx @playwright/mcp@latest --isolated`, then a new Claude Code
session. `--isolated` gives each session its own browser profile. Without it, the first session to
open a browser locks the shared profile, and every other session's tools fail with "Browser is
already in use".

## Agent logins

Agents use their own made-up accounts (CLAUDE.md → Environment). `db:seed` creates them
alongside the demo users, deleting nothing of yours, and writes their logins to
`.agent-main-session`, `.agent-critic-session` and `.agent-staff-session`: gitignored, readable
only by you, never printed. `agent-staff` is an admin (`staff_role = 'admin'`, never a super admin),
so agents can check the staff pages at `/admin` while `agent-critic` sees what an ordinary user
sees. An admin can't appoint staff (that needs a super admin), and a reset doesn't undo what it did
to other accounts (hiding one, revoking its keys), so agents only look at those pages.
`pnpm --filter @forkyou/api db:reset-agent agent-critic` deletes that account and everything it
changed, recreates it with a week of sample coding and writes a new login file. Run it when an
agent's data gets in the way or its login expires (after 30 days).

## Session status

A Claude Code session in this repo starts by running `node scripts/dev/session-status.mjs`
(`.claude/settings.json` → SessionStart): the branch and its uncommitted files, the branch's open
PR and its CI, the next open issue on the launch plan (#67), and open issues that aren't on it. It
reads git and `gh`, so it's never stale; without `gh` it prints only what git knows. Run it yourself
any time.

## GitHub

Ruleset and environment: [deployment.md → Pipelines](deployment.md#pipelines).

- **Dependabot** sometimes ignores `@dependabot rebase`: use `gh pr update-branch` without a
  conflict, `@dependabot recreate` with one.
- **Stacked PRs:** squash-merging the base with `--delete-branch` closes the PR on top. Retarget it
  to `main` first; force-pushing is blocked, so update it by merging `main` into it.

## VS Code extension

Run the dev build in its own profile, so it leaves your settings and the Marketplace ForkYou alone
(`forkyou.apiUrl` works only in user settings). With `pnpm dev` running, from a regular terminal (VS
Code's integrated one hands the request to the current window, which ignores `--user-data-dir`):

```bash
mkdir -p ~/.forkyou-vscode-dev/user-data/User   # the profile, once
echo '{ "forkyou.apiUrl": "http://localhost:3000/api" }' > ~/.forkyou-vscode-dev/user-data/User/settings.json
pnpm --filter forkyou dev        # rebuild the extension on change (its own terminal)
code --user-data-dir ~/.forkyou-vscode-dev/user-data \
  --extensions-dir ~/.forkyou-vscode-dev/extensions \
  --extensionDevelopmentPath="$PWD/extensions/vscode" --new-window
```

Keep the profile path short: VS Code puts a socket in it, macOS caps socket paths near 100
characters, and past that VS Code exits silently. Run **ForkYou: Configure API Key** with a key from
`db:seed` or Settings; logs are in **ForkYou: Show Log**; **Developer: Reload Window** loads a
rebuild. `pnpm --filter forkyou package` builds `extensions/vscode/forkyou-<version>.vsix` (install
with `code --install-extension <file>`), and `pnpm --filter forkyou check:package` checks it holds
only the expected files, needs nothing but `vscode` and Node built-ins, and loads. CI runs both on
every PR: a broken package only shows up after people install it.

## Troubleshooting

| Symptom                                               | Fix                                                                         |
| ----------------------------------------------------- | --------------------------------------------------------------------------- |
| `Cannot find module '@forkyou/shared'` or stale types | `pnpm --filter @forkyou/shared build` (turbo does this for `dev`/`build`)   |
| Tests fail with connection refused                    | Postgres isn't running, or `forkyou_v2_test` doesn't exist                  |
| `Invalid environment` on API start                    | A variable in `apps/api/.env` is missing or malformed; the message names it |
| Login redirects to `/login?error=state`               | The OAuth state cookie expired (10 min) or cookies are blocked; retry       |
| Dashboard redirects to `/login`                       | Not signed in, or the API isn't running on `API_URL`                        |
