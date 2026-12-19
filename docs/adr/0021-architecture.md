# 0021: Architecture: API, web, contract and extension

**Status:** accepted · **Date:** 2026-12-19 · **Area:** architecture · Merges ADR 0001 and ADR 0005

## Context

ForkYou tracks coding time from editor extensions. The core workload is ingestion: extensions post
session batches every minute and send presence heartbeats, and the site runs aggregation queries
over them. That needs a long-lived database pool, an in-process cache and per-user locks, which fit
a long-running server better than serverless route handlers. ForkYou 1.x (a NestJS API, and a VS
Code extension in another repository) was replaced by a rewrite; this ADR records how 2.0 is laid
out.

## Decisions

1. **One pnpm/Turborepo monorepo holds every part.** `apps/api`, `apps/web`, `packages/shared` and
   `extensions/vscode` live in this repository, so a contract change and the client changes that
   follow it land in one pull request.
2. **The API is a dedicated Hono server on Node.** It uses Drizzle ORM and Postgres and runs as a
   container on a Docker host, not as serverless functions. Dependencies are passed explicitly
   (`createApp(deps)`), with no DI framework.
3. **The web app is Next.js on Vercel and never touches the database.** It reads and writes only
   through the API.
4. **`packages/shared` is the one wire contract.** Its Zod schemas, types and limits are used by the
   API to validate, by the web for types and by every extension.
5. **Browsers see one origin.** The web app rewrites `/api/*` to the API. There is no CORS, and the
   session cookie is first-party.
6. **The VS Code extension is 2.0.0 under the same Marketplace ID (`ForkYou.forkyou`).** 1.x users
   get it as an automatic update. On first start it deletes the 1.x key from `globalState` without
   sending it anywhere and asks for a new key.
7. **The extension bundles `@forkyou/shared` with esbuild.** It validates against the same schemas
   and limits as the API.
8. **The API key lives in `SecretStorage` (the OS keychain).** Never in settings or `globalState`.
9. **`forkyou.apiUrl` is application-scoped and must be HTTPS, or HTTP to localhost.** A cloned
   repository's `.vscode/settings.json` can't redirect the key, and a typo can't send it
   unencrypted. An invalid URL falls back to the default with a warning.
10. **Extension logic doesn't import `vscode`.** Session tracking, the queue, the API client and the
    rest are plain TypeScript, unit-tested with Vitest. Only `extension.ts` (wiring editor events),
    `editor.ts` and `status.ts` import `vscode`.
11. **Each VS Code window keeps its own queue file and adopts stale ones.** Windows share storage,
    so each writes only `queue-<windowId>.json` in `globalStorageUri`. A window adopts the files of
    windows that stopped refreshing theirs. Adopting can resend sessions, which the server drops as
    duplicates by id; it can never lose them.
12. **2.0 is published only when it can fully replace 1.x.** Both must be true: the 2.0 API is
    reachable at `forkyou.dev`, and the extension tracks sessions, queues them offline and sends
    presence. Auto-update moves every 1.x user at once; shipping sign-in alone would silently stop
    recording their time.

## Why

- **A dedicated API** suits steady ingestion and locking. The cost is two deploy targets, but each
  is simple and scales on its own.
- **Hono** is small and fast, uses Web-standard `Request`/`Response`, and is easy to test with
  `app.request()`. Explicit dependencies keep tests simple.
- **One contract package and one repository** mean a contract change that breaks the web or the
  extension fails `pnpm check` and CI, instead of breaking shipped clients later.
- **One origin** removes CORS, keeps cookies first-party and keeps cross-site requests away from the
  cookie endpoints.
- **The 1.x extension** called endpoints that now return `410`, signed requests with a shared
  secret (dropped in [ADR 0022](0022-trusting-clients.md)), sent file paths, kept its key in plain
  `globalState` and held unsynced activity in memory only. Fixing it meant replacing nearly every
  file, so 2.0 is a rewrite. Keeping the Marketplace ID keeps its users.
- **Costs accepted:**
  - The bundle includes Zod (about 450 KB minified). `zod/mini` is the option if size matters.
  - With two windows open, each sends presence. An idle window can briefly mark the user offline
    while they code in another, until the next heartbeat (60 s or less).
