# Development

## Run everything with Docker

If you only want to try the app, or work on something without installing Node and Postgres:

```bash
docker compose up --build        # web http://localhost:3000, api http://localhost:4000
docker compose run --rm seed     # demo users; prints an API key and a session cookie
docker compose down              # stop; add -v to also delete the database
```

- Data lives in the `forkyou_pgdata` volume and survives `down`/`up`.
- Ports are bound to `127.0.0.1` only. If one is taken (say, you also run Postgres natively), set
  `POSTGRES_PORT`, `API_PORT` or `WEB_PORT` in a `.env` file at the repo root.
- GitHub login: create an OAuth app as described [below](#github-oauth-for-real-login) and put
  `GITHUB_CLIENT_ID` and `GITHUB_CLIENT_SECRET` in that same root `.env`.
- The images rebuild only with `--build`. After pulling changes, run `docker compose up --build`.

The stack runs the production images (`apps/api/Dockerfile`, `apps/web/Dockerfile`), so it doesn't
hot-reload. For day-to-day development, use the setup below.

## Prerequisites

- Node 24 (`nvm use` reads `.nvmrc`)
- pnpm 10 (`corepack enable`)
- PostgreSQL 17: native (`brew install postgresql@17`), or `docker compose up -d postgres` from
  the repo root

## First-time setup

```bash
pnpm install        # also points git at the commit hooks in .githooks/ (see below)

# Databases (native Postgres). With Docker, `docker compose up -d postgres` creates both;
# use the forkyou:forkyou URLs from docker-compose.yml in your .env.
createdb forkyou_v2
createdb forkyou_v2_test

cp apps/api/.env.example apps/api/.env
cp apps/web/.env.example apps/web/.env.local

pnpm db:migrate
pnpm dev            # web http://localhost:3000, api http://localhost:4000
```

### GitHub OAuth (for real login)

1. Go to https://github.com/settings/developers → **New OAuth App**.
2. Homepage URL: `http://localhost:3000`
3. Authorization callback URL: `http://localhost:3000/api/auth/github/callback`
   (through the web proxy, so the cookie is set on the web origin).
4. Put the client id and secret in `apps/api/.env` and restart `pnpm dev`.

Without these, the app runs but "Continue with GitHub" returns `503 oauth_unconfigured`.

### Testing without GitHub

```bash
pnpm --filter @forkyou/api db:seed
```

This creates demo users with a week of sessions and prints an API key and a session cookie. Set the
cookie in DevTools (Application → Cookies → `fy_session`) to browse as the demo user, and use the
key with curl:

```bash
curl -H "Authorization: Bearer fy_…" http://localhost:4000/v1/me
```

To see the staff pages (`/admin`) as the demo user, make it a super admin: its GitHub id is
`9000001`. Add this to `apps/api/.env` and restart `pnpm dev`; the "Staff" link appears in the
header. Everyone else gets a 404 there.

```bash
SUPER_ADMIN_GITHUB_IDS=9000001
```

## Everyday commands

| Command                                           | Notes                                                         |
| ------------------------------------------------- | ------------------------------------------------------------- |
| `pnpm dev`                                        | Turbo builds `packages/shared` first, then watches everything |
| `pnpm check`                                      | What CI runs. It builds: not while `pnpm dev` runs here.      |
| `pnpm test`                                       | All packages. API tests need `TEST_DATABASE_URL`.             |
| `pnpm --filter @forkyou/api test:watch`           | API tests in watch mode                                       |
| `pnpm --filter @forkyou/api db:studio`            | Drizzle Studio (browse the DB)                                |
| `pnpm --filter @forkyou/api db:rebuild-rollups`   | Recompute `daily_stats` from `coding_sessions`                |
| `pnpm --filter @forkyou/api db:award-badges`      | Award everyone the badges their history earned (ADR 0026)     |
| `pnpm --filter @forkyou/api leaderboard list`     | Accounts hidden from the leaderboard (`hide`, `show` too)     |
| `pnpm lint:fix`                                   | Format and autofix                                            |
| `node apps/web/scripts/update-language-logos.mjs` | Recopy the language logos from Devicon (see below)            |
| `node apps/web/scripts/update-card-fonts.mjs`     | Recopy the share cards' fonts from Google Fonts (see below)   |

### Language logos

`apps/web/public/languages/` holds the few Devicon logos ForkYou shows, plus Devicon's MIT
`LICENSE`. They're copied in, not installed, because the `devicon` package is 61 MB for 2,000+
icons. To add a language, add its logo to `LOGOS` in `apps/web/scripts/update-language-logos.mjs`,
point the language at it in `apps/web/src/lib/languages.ts`, and run the script; a test fails if a
logo the table names is missing. The files are kept exactly as Devicon publishes them, so Biome
skips that folder (`biome.json` → `files.includes`).

### Share card fonts

The share cards are drawn by `next/og` (ADR 0010), which needs static TTF files, not `next/font`.
`apps/web/assets/card-fonts/` holds exactly the weights the cards use, with each family's SIL
Open Font License. To add a weight, add it to `FONTS` in `apps/web/scripts/update-card-fonts.mjs`
and to `FONTS` in `apps/web/src/lib/share-assets.server.ts`, then run the script.
`next.config.ts` → `outputFileTracingIncludes` ships these files and the artwork in `public/` with
the `/share/card` route.

## Tests

- **API** (`apps/api/test/`): integration tests against a real Postgres. Each test starts from empty
  tables, the clock is fixed (`NOW` in `helpers.ts`), and GitHub is faked. The setup refuses to run
  against a database whose name doesn't contain `test`. The database is `TEST_DATABASE_URL`, else a
  worktree's own (see Worktrees, optional), else `forkyou_v2_test` (`apps/api/test/database-url.ts`).
- **Shared** (`packages/shared/src/*.test.ts`): schema rules.
- **Web** (`apps/web/src/**/*.test.ts` and `*.test.tsx`): pure helpers (formatting), and the shared
  components in `src/components/ui/` and `src/components/charts/`, rendered in jsdom with Testing
  Library. While `pnpm dev` runs, <http://localhost:3000/dev/ui> shows every component and chart in
  both themes (it's a 404 in production).

- **Repo scripts** (`scripts/*.test.mjs`): Node's own test runner, `pnpm test:scripts`.

## Commit hooks

`pnpm install` runs `git config core.hooksPath .githooks`, so every commit goes through
`scripts/check-private.mjs`. It blocks a commit whose added lines or message contain something that
looks like a secret (a `fy_…` API key, a GitHub token, a private key, a password in a non-local
URL) or one of your own private details. The project is public, and a secret that reaches GitHub
has to be rotated, not just deleted.

Your private details stay on your machine, never in the repo. Put one per line in
`.git/info/private-terms` (your handle, your name, an internal hostname); your git email is
always checked. If the hook blocks text that is fine to publish, such as the repository's own URL,
add that exact text to `.git/info/private-allow`:

```bash
echo "Ada Lovelace" >> .git/info/private-terms
echo "github.com/ada/forkyou" >> .git/info/private-allow
```

The hooks run `node`, so it must be on your PATH; git apps that don't load your shell (nvm) may
not find it. Don't skip the hook with `--no-verify`. If it's wrong, fix
`scripts/check-private.mjs` and its tests.

## Checking UI changes

Tests don't show you the page. With `pnpm dev` running, the `verify-ui` sweep loads pages in
headless Chrome in both themes at 360, 390, 768 and 1280 px. It reports console errors, failed
requests, sideways scrolling, anything cut off at the window's edge, text spilling out or broken
onto two lines, broken images and controls without a name, and saves a screenshot of each:

```bash
node .claude/skills/verify-ui/sweep.mjs --pages '/,/leaderboard' --session-file <file with an fy_session token>
```

`db:seed` prints a session token for `demo`, and agents use their own (see Agent logins).
`.claude/skills/verify-ui/SKILL.md` is the full checklist, including driving dialogs and forms by
hand; AI agents follow it as the `verify-ui` skill, and the `design-critic` agent
(`.claude/agents/`) uses it when it reviews a change.

Driving dialogs and forms needs the [Playwright MCP server](https://github.com/microsoft/playwright-mcp)
(Apache-2.0) in your Claude Code. It isn't a project dependency; add it once for all your projects,
then start a new session so its tools load:

```bash
claude mcp add --scope user playwright -- npx @playwright/mcp@latest
```

## Agent logins

Agents look at the running app as their own made-up accounts, never as you or the demo users:
`agent-main` for the main session and `agent-critic` for the `design-critic`. `db:seed` creates
both (along with the demo users, deleting nothing of yours) and writes their logins to
`.agent-main-session` and `.agent-critic-session` in the repo root: gitignored, readable only by
you, never printed.

```bash
pnpm --filter @forkyou/api db:seed                          # demo users, and both agent accounts
pnpm --filter @forkyou/api db:reset-agent agent-critic      # start one agent's account over
```

`db:reset-agent` deletes that account and everything it changed, creates it again with a week of
sample coding, and writes a new login file. Run it when an agent's data gets in the way or its
login expires (after 30 days).

## GitHub

Settings that live on GitHub, not in the repository:

- **Ruleset "Protect main":** every change goes through a PR (no approvals required), merges are
  squash-only with linear history, the "Lint, typecheck, test, build" and "Docker images build"
  checks must pass, review threads must be resolved, and nobody can force-push or bypass it.
- **`production` environment:** deploys only from `main`, after a maintainer approves the run.
- **CodeRabbit** reads `.coderabbit.yaml` but doesn't review automatically yet; comment
  `@coderabbitai review` on a PR to ask for one.
- **Dependabot** sometimes ignores `@dependabot rebase`: use `gh pr update-branch` when there's no
  conflict, or `@dependabot recreate` when there is.
- **Stacked PRs:** squash-merging a base PR with `--delete-branch` closes the PR stacked on it.
  Retarget the stacked PR to `main` first, then rebase it onto `main`; force-pushing is blocked, so
  update it by merging `main` into it.

## Worktrees

Optional, for running two branches at once. Day-to-day work happens on a branch in the main
checkout, where `pnpm dev` shows it live (CLAUDE.md → Local environment notes). A worktree is a
second checkout with its own `.next` and databases:

```bash
node scripts/worktree.mjs feat/my-branch                 # new branch from origin/main, or an existing one
node scripts/worktree.mjs feat/my-branch --from main     # start the new branch from another ref
node scripts/worktree.mjs feat/my-branch --preview      # also a seeded database to run the branch on
node scripts/worktree.mjs --remove feat/my-branch        # remove it when the branch has merged
```

It goes next to the repository, in `../<repo folder>-worktrees/feat-my-branch`, so nothing in the
repository sees a second copy. Creating one installs dependencies, builds `packages/shared`, makes
the worktree its own test database and prints a free port. Removing it drops its databases. Why it
matters:

- `pnpm dev` reloads on every change in its checkout. A branch with a migration there would make
  the running API query columns your dev database doesn't have yet, until you run `pnpm db:migrate`.
- `next build` and `next dev` both write `apps/web/.next`. A worktree has its own, so you can build,
  or run that branch's web app against your running API, without stopping `pnpm dev`:

  ```bash
  API_URL=http://localhost:4000 pnpm --filter @forkyou/web exec next dev -p 3100
  ```

- API tests empty every table before each test and apply the branch's migrations. Each worktree's
  tests use their own database (`forkyou_v2_test_<branch>_<hash>`, named in the worktree's gitignored
  `.test-database-url`), so two branches tested at the same time don't wipe each other's rows or
  mix their migrations. `TEST_DATABASE_URL` still wins if you set it; the main checkout uses
  `forkyou_v2_test` as before.
- **Run a branch's app on its own data with `--preview`.** Don't point a branch's API at its test
  database: the next test run empties it under you. `--preview` (when you create the worktree, or
  later on one that exists) makes a preview database (`forkyou_v2_preview_<branch>_<hash>`),
  applies the branch's migrations, seeds the demo users and prints the commands to start that
  branch's API and web app on free ports:

  ```bash
  DATABASE_URL=$(cat .preview-database-url) PORT=4200 WEB_URL=http://localhost:3100 \
    pnpm --filter @forkyou/api dev
  API_URL=http://localhost:4200 pnpm --filter @forkyou/web exec next dev -p 3100
  ```

  It signs you in as `demo`: the session cookie is in the worktree's `.preview-session` (readable
  only by you, gitignored), ready for the verify-ui sweep's `--session-file`. Your dev database is
  never touched, and `--remove` drops the preview database too. Run `--preview` again after the
  branch gains a migration: it applies it. To start over with fresh demo data (or once the session
  expires after 30 days), delete `.preview-database-url` and run `--preview` again. The script also
  lists its files in the repository's shared `.git/info/exclude`, so a branch cut before
  `.gitignore` named them can't commit the session by accident.

## Making changes

**Contract change** (request/response shape or limit):

1. Edit `packages/shared/src/schemas.ts` or `constants.ts`.
2. Update the API handler or service, then the web usage.
3. Update `docs/api.md`. Is it additive? If not, read "Versioning" there first.

**Schema change**:

1. Edit `apps/api/src/db/schema.ts`.
2. `pnpm db:generate`, review the SQL, `pnpm db:migrate`.
3. Commit `apps/api/drizzle/` with the change. Update `docs/data-model.md`.

**New environment variable**: add it to `apps/api/src/env.ts` (validated at startup), the right
`.env.example`, and `docs/deployment.md`.

## VS Code extension

Run the dev build in a separate VS Code profile, so it doesn't touch your settings or clash with
ForkYou from the Marketplace. Create the profile once, pointing the extension at your local server:

```bash
mkdir -p ~/.forkyou-vscode-dev/user-data/User
echo '{ "forkyou.apiUrl": "http://localhost:3000/api" }' > ~/.forkyou-vscode-dev/user-data/User/settings.json
```

Then, with `pnpm dev` running:

```bash
pnpm --filter forkyou dev        # rebuild the extension on change (its own terminal)
code --user-data-dir ~/.forkyou-vscode-dev/user-data \
  --extensions-dir ~/.forkyou-vscode-dev/extensions \
  --extensionDevelopmentPath="$PWD/extensions/vscode" --new-window
```

Run **ForkYou: Configure API Key** with a key from `db:seed` or Settings. Logs are under
**ForkYou: Show Log**. Run **Developer: Reload Window** to pick up a rebuild.

- Run `code` from a regular terminal. In VS Code's integrated terminal it hands the request to the
  current window, which ignores `--user-data-dir`.
- Keep the profile path short. VS Code puts a socket in it, and macOS limits socket paths to about
  100 characters; with a longer path VS Code exits without an error.
- `forkyou.apiUrl` only works in user settings (it's ignored in workspace settings), which is why
  it goes in the profile.

`pnpm --filter forkyou package` builds `extensions/vscode/forkyou-<version>.vsix`, which you can
install with `code --install-extension <file>`. Then run `pnpm --filter forkyou check:package`:
it checks the `.vsix` contains only the expected files, that the bundle requires nothing but
`vscode` and Node built-ins, and that it loads. CI runs both on every pull request, because a broken
package only shows up after people install it.

## Troubleshooting

| Symptom                                               | Fix                                                                         |
| ----------------------------------------------------- | --------------------------------------------------------------------------- |
| `Cannot find module '@forkyou/shared'` or stale types | `pnpm --filter @forkyou/shared build` (turbo does this for `dev`/`build`)   |
| Tests fail with connection refused                    | Postgres isn't running, or `forkyou_v2_test` doesn't exist                  |
| `Invalid environment` on API start                    | A variable in `apps/api/.env` is missing or malformed; the message names it |
| Login redirects to `/login?error=state`               | The OAuth state cookie expired (10 min) or cookies are blocked; retry       |
| Dashboard redirects to `/login`                       | Not signed in, or the API isn't running on `API_URL`                        |
