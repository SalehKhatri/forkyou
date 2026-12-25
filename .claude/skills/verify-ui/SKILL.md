---

name: verify-ui
description: Look at a web change in a real browser before calling it done. Sweeps the affected pages of the running dev server in both themes at phone, tablet and desktop widths (console errors, failed requests, sideways scrolling, spilling or wrapped text, broken images, unnamed controls, contrast, tap targets, heading order, reduced motion, sizes across states, screenshots), then drives the changed interactions by hand. Use after any change under apps/web, when reviewing one, or when someone asks to check, test or screenshot the UI.
---

# verify-ui

Tests prove the logic; this proves the page. Every UI change gets looked at
in both themes (review-flow step 4). Do all four steps, and report what you saw, including what you
couldn't check.

## 1. Check the environment first

```bash
pg_isready -h localhost -p 5432                                  # Postgres for the dev API
curl -s -o /dev/null -w '%{http_code}\n' http://localhost:3000/  # web: expect 200
curl -s -o /dev/null -w '%{http_code}\n' 'http://localhost:4000/v1/leaderboard?range=day'  # API: expect 200
```

If Postgres or a server is down, say so and stop: errors from a stopped database look like app
bugs. Don't start, stop or restart the user's `pnpm dev`.

## 2. Get a signed-in session

Most pages need one. Pass your login file (below) with `--session-file`; never print the token or
write it to another file.

- Sign in as your own agent account: `.agent-main-session` in the repo root for the main session,
  `.agent-critic-session` for the `design-critic`. Write only as that account.
- Staff pages (`/admin`, a 404 for anyone else) need `.agent-staff-session`, an admin, for either
  agent. Use it only for them, so the other pages show what an ordinary user sees, and only to look:
  no staff action (hide, show, revoke keys) on any account but `agent-main` and `agent-critic`,
  because a reset doesn't undo it.
- If the file is missing or expired (sessions last 30 days), or the account's data is in the way,
  run `pnpm --filter @forkyou/api db:reset-agent <name>`: it touches only that account.
- **Never put a token in a page path** (`/f/<token>`, an invite link): the sweep writes paths into
  screenshot names and `report.json`. Check such a page with `curl` into a file and grep for the
  expected text.
- Pages that need data (a long streak, a full week, badges) need that data in the dev database.
  Add it only to your own agent account, through `ingestSessions` so the rollups stay right; ask
  before touching any other account.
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
- `--every <px>` sweeps every `<px>` from 320 to 1440 instead of `--widths`, takes no screenshots
  and prints only problems: once for those found at every width, then each width's own. For
  layouts that break between the standard widths.
- `--same-size '<box>|<box>' --states '<click>|<click>'` clicks each state in turn (a real mouse
  press, so Radix tabs switch) and fails if a box's width or height differs from the page as it
  loaded: a card that grows when the range changes.
- `--states` alone clicks as a person does: the pointer rests on the element for 300 ms first, so
  hover states show. After each click, anything that started animating fails if it animates a
  property other than transform, opacity, colour or clip-path, or runs a one-off over 1 s
  (brand.md → Motion). Endless loops are allowed. `report.json` lists everything that animated
  under `animated`.
- `--frames 0,100,200,400,800` with `--states`, one `--widths` and one `--themes`: after each
  click, screenshots of the window at those milliseconds of animation (`…-click1-100ms.png`),
  played at a tenth of the speed so taking a screenshot doesn't skew the early ones. Add
  `--cursor on` to draw the pointer in them. For judging how an interaction feels.
- `--throttle slow` loads each page over a slow network (400 ms, 1.6 Mbps) and fails one whose
  layout shifts more than 0.1, Web Vitals' "good" limit; `report.json` has the score as
  `layoutShiftScore`. It checks shifting, not speed. With `--css`, the stylesheet's own shift
  counts too.

The sweep waits for `data-ready` on `<html>` (`apps/web/src/lib/page-ready.ts`), set once React
has hydrated and live parts have their first data, so clicks work and counts are in. Without it
after 10 s it waits for the network instead and says so in a `(look)` line.

Read the output:

- `✗` lines are problems: console errors and failed requests, a trackpad swipe scrolling the page
  sideways, text spilling past its box, broken images, images without `alt`, buttons or links
  without a name, fields without a label, duplicate ids, text on a solid background below 4.5:1
  (3:1 if large; `aria-hidden` decoration is exempt), controls whose tap area (an absolutely placed
  `::before`/`::after` counts) is under 44 × 44 px on phones (links inside a sentence, and cells of a
  grid marked `data-tap-grid` with its reason, are exempt),
  no or two `h1`s or a skipped heading level, anything animating over 10 ms under
  `--reduced-motion reduce`, `--same-size` boxes that changed, motion after a `--states` click
  that brand.md doesn't allow, and layout shift over 0.1 under `--throttle slow`. `·` lines have
  only `(look)` items. The rules are in `checks.mjs`, tested by `pnpm test:scripts`.
- `(look)` lines need your judgement: something reaching past the window's edge (cut off there,
  even when the page can't scroll), text cut off with an ellipsis, a short label broken onto two
  lines ("27h" over "42m"), text on a gradient, image or see-through layer whose contrast the
  script can't know. Open the screenshot and decide whether it's intended.
- Ending up at `/login` means the session didn't work.

Then **open the screenshots** of the changed parts with Read, in both themes and at the narrowest
and widest widths at least. The script can't tell you that colours clash, something overlaps,
spacing is off or the design was not followed (docs/brand.md). Only looking can.

## 4. Drive what changed

The sweep only loads pages. For dialogs, forms, menus, toggles and anything else that changes on
click, use the Playwright MCP tools (`browser_navigate`, `browser_snapshot`, `browser_click`,
`browser_type`, `browser_press_key`, `browser_take_screenshot`, `browser_evaluate`,
`browser_console_messages`, and `browser_run_code_unsafe` for signing in only).

- **Sign in:** `browser_navigate` to `http://localhost:3000` first (the cookie takes that page's
  origin), then let Playwright read your login file itself, so the token never appears in a tool
  call's input or output (the transcript keeps both). Call `browser_run_code_unsafe` with this,
  putting the repo's absolute path (`pwd`) and your file's name in the URL:

  ```js
  async (page) => {
    const file = await page.context().newPage();
    let value;
    try {
      await file.goto("file://<repo root>/.agent-<name>-session");
      value = (await file.locator("body").innerText()).trim();
    } finally {
      await file.close();
    }
    if (!value) return "empty login file";
    await page.context().addCookies([
      { name: "fy_session", value, url: new URL(page.url()).origin, httpOnly: true, sameSite: "Lax" },
    ]);
    await page.reload();
    return "signed in";
  }
  ```

  Never type or paste the token into `browser_evaluate`, `document.cookie` or any other call. If
  the tool isn't callable or the call fails, Playwright sign-in isn't available: say so, check
  signed-in pages with the sweep only, and list each interaction on them under "couldn't check".
- **Wait for hydration before clicking:** a server-rendered button ignores clicks until React has
  attached to it. Poll until the element has a `__reactProps…` key (or wait for something only the
  client renders), then click.
- **Theme:** set the `fy_theme` cookie to `light` or `dark` with `browser_evaluate` →
  `document.cookie = "fy_theme=dark; path=/"` and reload. It isn't a secret.
- Do the user's path end to end: open the thing, change each option, submit, see the result
  persist after a reload, and check the failure path (an error message, a disabled state).
- **Keyboard:** reach it with Tab, use it with Enter, Space and Escape. A closed dialog should
  return focus to the button that opened it. Focus should be visible.
- After each step check `browser_console_messages` for errors.

The tools may be deferred: if you see their names but can't call them, load them with `ToolSearch`
(`select:mcp__playwright__browser_navigate,…`) first. "Browser is already in use" means the server
runs without `--isolated` and another session holds the browser (docs/development.md → Checking UI
changes): that counts as not available. Never drive the browser with a script of your own (the sign-in snippet is the one exception). If they
can't be loaded or used, say so in your report's first line
(`Playwright: not available`) and list each interaction under "couldn't check": the sweep doesn't
replace them.

## Report

- The pages, widths and themes swept, and the problems with their screenshot paths.
- The interactions you drove and what happened.
- What you couldn't check, and why.
