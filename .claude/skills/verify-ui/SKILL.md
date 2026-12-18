---

name: verify-ui
description: Look at a web change in a real browser before calling it done. Sweeps the affected pages of the running dev server in both themes at phone, tablet and desktop widths (console errors, failed requests, sideways scrolling, spilling or wrapped text, broken images, unnamed controls, screenshots), then drives the changed interactions by hand. Use after any change under apps/web, when reviewing one, or when someone asks to check, test or screenshot the UI.
---

# verify-ui

Tests prove the logic; this proves the page. CLAUDE.md → Workflow step 5 asks for every UI change
to be looked at in both themes. Do all four steps, and report what you saw, including what you
couldn't check.

## 1. Check the environment first

```bash
pg_isready -h localhost -p 5432                                  # Postgres for the dev API
curl -s -o /dev/null -w '%{http_code}\n' http://localhost:3000/  # web: expect 200
curl -s -o /dev/null -w '%{http_code}\n' 'http://localhost:4000/v1/leaderboard?range=day'  # API: expect 200
```

If Postgres or a server is down, say so and stop: errors from a stopped database look like app
bugs. Don't start, stop or restart the user's `pnpm dev`, and never run `next build` while it runs
(both write `apps/web/.next`).

## 2. Get a signed-in session

Most pages need one. Keep the token in a file outside the repo (`chmod 600`), pass the file, and
never print the token or commit it.

- If the user gave you a token file, use it.
- In a worktree made with `--preview` (`node scripts/worktree.mjs <branch> --preview`), use its
  `.preview-session`: its servers run on a seeded preview database, so nothing needs asking.
- Otherwise ask before writing to their dev database. With their OK,
  `pnpm --filter @forkyou/api db:seed` creates the demo users and prints a `fy_session` value for
  `demo`.
- Pages that need data (a long streak, a full week, badges) need that data in the dev database.
  Ask before adding it, and add it through `ingestSessions` so the rollups stay right.
- Data on the board can take up to 30 s to appear: the leaderboard is cached.

## 3. Sweep the pages the change touches

```bash
node .claude/skills/verify-ui/sweep.mjs --pages '/,/leaderboard?range=week' --session-file <token file>
```

Quote `--pages` (zsh expands `?`). Defaults: both themes, widths 360, 390, 768 and 1280, and
screenshots plus `report.json` in a new temp folder (`--out <dir>` to choose one). Add
`--reduced-motion reduce` to see the pages as someone with reduced motion turned on does. Add every page
that renders a changed component, and `/dev/ui`, which shows each shared component in both themes.

Two options for looking closely:

- `--select '<css selector>'` screenshots only the first visible match (a board, a card) instead of
  the whole page. Smaller images are easier to compare, and cheaper for an agent to read.
- `--css <file>` injects a stylesheet after each page loads, so you can try a fix live. The
  screenshots end in `-css.png`, and every check runs on the changed page, so the run tells you
  whether the fix cuts anything off.

Read the output:

- `✗` lines are problems: console errors and failed requests, a trackpad swipe scrolling the page
  sideways, text spilling past its box, broken images, images without `alt`, buttons or links
  without a name, fields without a label, duplicate ids. `·` lines have only `(look)` items.
- `(look)` lines need your judgement: something reaching past the window's edge (cut off there,
  even when the page can't scroll), text cut off with an ellipsis, a short label broken onto two
  lines ("27h" over "42m"). Open the screenshot and decide whether it's intended.
- Ending up at `/login` means the session didn't work.

Then **open the screenshots** of the changed parts with Read, in both themes and at the narrowest
and widest widths at least. The script can't tell you that colours clash, something overlaps,
spacing is off or the design was not followed (docs/brand.md). Only looking can.

## 4. Drive what changed

The sweep only loads pages. For dialogs, forms, menus, toggles and anything else that changes on
click, use the Playwright MCP tools (`browser_navigate`, `browser_snapshot`, `browser_click`,
`browser_type`, `browser_press_key`, `browser_take_screenshot`, `browser_evaluate`,
`browser_console_messages`).

- **Sign in:** open the base URL, then
  `browser_evaluate` → `document.cookie = "fy_session=<token>; path=/"` and reload.
- **Theme:** set the `fy_theme` cookie to `light` or `dark` the same way.
- Do the user's path end to end: open the thing, change each option, submit, see the result
  persist after a reload, and check the failure path (an error message, a disabled state).
- **Keyboard:** reach it with Tab, use it with Enter, Space and Escape. A closed dialog should
  return focus to the button that opened it. Focus should be visible.
- After each step check `browser_console_messages` for errors.

If the Playwright tools aren't loaded (they appear when a session starts), say so and drive the
flow another way, or list it under "couldn't check".

## Report

- The pages, widths and themes swept, and the problems with their screenshot paths.
- The interactions you drove and what happened.
- What you couldn't check, and why.
