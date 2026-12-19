# How coding time is tracked

What counts as coding time, how accurate it is, and what stops inflation. The extension decides when
you're working ([`tracker.ts`](../extensions/vscode/src/tracker.ts), wired in
[`editor.ts`](../extensions/vscode/src/editor.ts)), for honest users; the server decides what it
accepts ([`ingest.ts`](../apps/api/src/services/ingest.ts)): only it can enforce rules (ADR 0022).

## What counts as working

You're working only while VS Code is focused and you've used it recently. Activity is:

| Signal                      | Typical cause                                         |
| --------------------------- | ----------------------------------------------------- |
| Edit in the active editor   | Typing, pasting, refactoring, accepting a suggestion  |
| Selection or cursor change  | Clicking, moving the cursor, selecting code           |
| Visible range change        | Scrolling, jumping to a definition                    |
| Switching editors           | Opening a file, changing tabs                         |
| Focusing the VS Code window | Coming back from another app                          |
| Terminal                    | Switching terminals, a command starting or finishing¹ |
| Tasks                       | A build or test task starting or finishing            |
| Debugger                    | Starting/stopping, stepping, setting breakpoints      |
| Notebooks                   | Adding or moving cells, a cell run starting or ending |

¹ Commands starting and finishing need VS Code 1.93+; older versions count terminal switches only.

Code signals count for that file's language and project. The others (terminal, tasks, debugger,
notebooks, focus) count for the active editor; with no editor open they only extend the session
you're in, never start one. Streaming output (a cell or command printing) doesn't count: nobody
needs to be there.

**Reading counts.** Scrolling, moving the cursor and clicking are activity, and quiet time between
two interactions counts while it's under **2 minutes**: ten minutes of reading with a scroll or
click every minute or so is ten minutes. Edits in background documents (a formatter touching other
files, Git, other extensions) don't count, nor do output panels, diffs, settings or other non-code documents.

## Sessions

Activity is grouped into **sessions**: continuous stretches in one language and project. A session:

- **starts** at the first activity,
- **ends at your last activity** after 2 idle minutes, which aren't counted,
- **ends the moment** VS Code loses focus (quiet time before that counts, up to 2 minutes),
- **ends** when you switch to a file in another language or workspace folder, starting a new one,
- is **split** into back-to-back pieces every 15 minutes (the server's limit),
- is **dropped** if it's shorter than a second.

### Example

| Time     | You                            | Counted                                         |
| -------- | ------------------------------ | ----------------------------------------------- |
| 10:00:00 | Open `api.ts`, start typing    | Session starts                                  |
| 10:01:30 | Stop typing, read the function | Still counting (gap under 2 min)                |
| 10:03:00 | Scroll down                    | 10:00:00–10:03:00 so far                        |
| 10:04:00 | Click into `README.md`         | TypeScript session ends: 4 min. Markdown starts |
| 10:04:40 | ⌘-Tab to the browser           | Markdown session ends: 40 s                     |
| 10:20:00 | Back, type in `api.ts`         | New TypeScript session                          |
| 10:21:00 | Walk away                      |                                                 |
| 10:23:00 | (2 min idle)                   | Session ends at 10:21:00: 1 min                 |

Total: 5 min 40 s. The 15 minutes in the browser and the 2 idle minutes aren't counted.

## How accurate it is

The rules aim to be **close for honest users and err low**: the leaderboard compares people, so
missing a little of someone's time beats giving anyone free time.

**Where it undercounts:**

- **Long stretches without input**: 2+ minutes on one screen ends the session at your last input.
- **Work outside VS Code**: docs in a browser, a separate terminal app, design tools, meetings.
- **VS Code visible but not focused**, for example on a second monitor while you type elsewhere.
- **Parts of VS Code without an activity signal** (an AI chat panel, the Git panel, search results,
  the file explorer): VS Code exposes no events for them, so they count only through the 2-minute
  gap. Typing a long terminal command counts when it starts running.
- **Rounding**: each session is rounded down to the second.

**Where it overcounts:**

- **Short breaks.** A gap of up to 2 minutes between interactions counts, even if you looked away.
- **Quiet time before blur.** Leaving VS Code within 2 minutes of your last interaction counts it.
- Never twice: **two windows** track separately, but the server rejects overlapping sessions.

**Lines added and removed** count line breaks inserted and line spans replaced in the active editor.
Edits an AI assistant applies to the open file count too, so line counts measure change volume, not
authorship. They're shown on your dashboard, not used for the leaderboard.

## Cheating

Assume a cheater runs any code on their machine and sends any request with their own API key. The
extension's rules don't bind them; only what the server enforces today is a defence:

| Rule ([ADR 0022](adr/0022-trusting-clients.md))                        | Stops                                                                |
| ---------------------------------------------------------------------- | -------------------------------------------------------------------- |
| A user's sessions can't overlap (2 s tolerance), under a per-user lock | Running several editors, scripts or replays at once to multiply time |
| Sessions can't end in the future (60 s clock skew allowed)             | Claiming time that hasn't happened                                   |
| Sessions can't be older than 7 days                                    | Backfilling months of fake history                                   |
| Sessions are 1 s – 15 min, at most 500 per request                     | Single giant sessions; oversized uploads                             |
| Session ids are unique                                                 | Re-sending the same session                                          |

Together these guarantee that **no account can claim more time than has actually passed**: at most
24 hours a day, 168 a week. Every request also needs a valid API key, so time is always tied to a
GitHub account that can be removed from the leaderboard.

### What that doesn't stop

That ceiling is far above what anyone codes. A script sending fake sessions, or a macro scrolling VS
Code, can record close to 24 hours a day and top the board: the server sees sessions, not the
activity behind them, so it can't tell an auto-scroller from someone reading.

| Approach                                 | Bounded by today                          |
| ---------------------------------------- | ----------------------------------------- |
| Fake sessions sent with curl or a script | Wall clock: ≤ 24 h/day                    |
| A macro that scrolls or types in VS Code | Wall clock: ≤ 24 h/day                    |
| Running several editors at once          | Fully stopped (overlap rule)              |
| Replaying old sessions                   | Fully stopped (ids, 7-day limit, overlap) |
| Modifying the extension                  | Same as a script                          |

Closing that gap is the server's job. The staff review queue
([`review.ts`](../apps/api/src/services/review.ts)) flags what a script does and a person rarely
does: 8 hours or more without a break over 10 minutes, or a week of at least 20 hours and five times
the average of the three before it. A flag only asks a person to look; moderators and admins can
then hide the account from the leaderboard (ADR 0024), and its owner keeps their stats and is told
on their dashboard. A daily cap was rejected: it penalises honest long days and still lets a cheater
hit it daily. Proving requests come from the genuine extension is impossible too (ADR 0022): its
proof would ship in a public package, and a macro can drive it anyway.
