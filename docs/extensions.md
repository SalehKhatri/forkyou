# Extension protocol

What every ForkYou editor plugin (VS Code, JetBrains, Neovim, …) must do. Shapes and limits come
from `packages/shared`; the VS Code extension can import it directly.

The VS Code extension in [`extensions/vscode`](../extensions/vscode) is the reference
implementation ([ADR 0021](adr/0021-architecture.md)).

## Setup

1. The user creates an API key at `/settings` and pastes it into the plugin.
2. The plugin calls `GET /v1/me` with `Authorization: Bearer <key>`. `200` means the key is valid;
   show the username. `401` means it's wrong or revoked.
3. Store the key in the editor's secret storage (VS Code `SecretStorage`, JetBrains `PasswordSafe`),
   not in plain settings.
4. Offer a setting to stop sending the project name (VS Code: `forkyou.sendProjectName`, on by
   default). `project` is optional in the schema.

## Sessions

[tracking.md](tracking.md) explains these rules, their accuracy and the anti-cheat model.

A **session** is a continuous stretch of activity in one language and project.

- **Start** on the first activity after being inactive. The reference extension counts edits,
  selection and scrolling, switching editors, focusing the window, the terminal, tasks, the
  debugger and notebooks
  ([tracking.md → What counts as working](tracking.md#what-counts-as-working)).
- **End** on: 2 minutes without interaction, editor window losing focus, switching to a file with a
  different language or project, or the editor closing.
- **Split** any session that reaches 15 minutes: close it and start a new one immediately.
- Discard sessions shorter than 1 second.
- Give every session a fresh UUID (v4) **when it closes**. The id is what makes retries safe.

## Sync

- Append closed sessions to a **persistent** queue (VS Code `globalState`, a file, etc.) so nothing
  is lost if the editor quits while offline.
- Every 60 s, if the queue is non-empty, send up to 500 sessions to `POST /v1/sessions`.
- On `200`: remove every session you sent. `accepted` and `duplicates` are counts; `rejected`
  lists ids with a reason. Rejected sessions will never be accepted, so retrying them would loop
  forever.
- On a network error or `5xx`: keep the queue and back off (60 s, 2 min, 4 min … capped at 15 min),
  waiting a random 50–100% of each step so clients don't all retry at once after an outage.
- On `401`: stop syncing and prompt the user to re-enter their key. Keep the queue.
- On `400`: a bug in the plugin. Log it, drop that batch, and report it.
- On `410`: the plugin is too old. Tell the user to update.
- On exit: close the current session and attempt one final sync (best effort).
- Drop queued sessions older than 7 days; the server would reject them anyway.
- If several editor windows can run the plugin at once and share storage, give each window its own
  queue so concurrent writes can't lose sessions. Resending is safe; losing isn't.

## Presence

- While the user is active (interacted with the focused window within the last 2 minutes), send
  `POST /v1/presence {"online": true, "language": "<current>", "editor": "vscode"}` every 60 s.
- Send `{"online": false}` when going idle, signing out or exiting.
- Losing focus stops the heartbeat without sending `offline`, and the server's 150 s online window
  runs out. Sending it would hide the user whenever they switch to the board to see themselves,
  and, with two VS Code windows, whenever they move to the other one.
- Presence is best effort: never retry or queue it.

## Privacy

Send only what's in the schema: each session's random id, start, length, language, editor,
project (workspace folder) name and the number of lines added and removed. Never send file paths, file
contents or anything that identifies files beyond the project name, and users can turn the project
name off (`forkyou.sendProjectName` in VS Code). While you code, the presence heartbeat sends only
whether you're online, your current language and the editor.

Besides the sessions, ForkYou stores two things about you that come from the website, not the
extension ([ADR 0026](adr/0026-badges-rows-and-time-zone.md)): your time zone, from the stats page, and the badges you
earn. The time zone is never shown to anyone else: only your own `/v1/me` returns it. It's used to
work out the badges' local days, nights and mornings and which days count towards your streak, and
to draw your profile's first week on the server ([ADR 0026](adr/0026-badges-rows-and-time-zone.md)). Moment badges (Night owl,
Early bird, Weekend warrior, Marathon) say when and how long you code, so only you see them unless
you switch on "Show my moment badges" in Settings.

Your row on the leaderboard can carry a style, a title and up to three badges, all presets you pick
from the badges you've earned ([ADR 0026](adr/0026-badges-rows-and-time-zone.md)). Everyone who sees the board sees
them; anything from a moment badge only while you show those.

Your public profile at `/u/<username>` ([ADR 0030](adr/0030-profiles-and-friends.md)) shows what the
board already does (your ranks, this week's time and top language, your row, whether you're coding
now if you allow it), your badges, and one more figure: your current streak, as a number of days.
Never which days, your hours, projects, lines or editors. Search engines are asked not to index it,
and "Public profile" in Settings → Privacy turns it off. Off, everyone but your friends sees only a
private page ([ADR 0030](adr/0030-profiles-and-friends.md)): your username and avatar, as on the board,
"Private profile" and Add friend, and your board row links there. So anyone can tell your account
exists, and send you a friend request.

Friends ([ADR 0030](adr/0030-profiles-and-friends.md)) are people you've both said yes to: one of you asks, the
other accepts, and either can remove the other without them being told, or block them at any time.
Someone you block still sees you on the boards, like everyone, but your profile shows them only
your avatar, name and that you've blocked them, and they can't send you friend requests.
A friend sees what's on your public profile even when you've switched it off, and your time and top
language on the friends board in every window (24 hours, 7 days, 30 days), even when you aren't in
the public top 100. The online dot and your language there follow your privacy switches, as
everywhere. A friend never sees more than a public profile holds: no days, hours, projects, lines or
editors. If staff hide your account, you're off your friends' boards too, and your profile tells your
friends only that it isn't available right now, never why; to everyone else it's as if there were
no account. Your data export lists your
friends, your requests and the people you've blocked.

You can choose a display name ([ADR 0032](adr/0032-display-names.md)). Everyone sees it beside your
username on your board rows and profile, never alone; not on share cards or "coding now", and to
nobody but staff while staff hide your account. It's stored apart from the name GitHub gives us, which stays private,
and it's in your data export. Staff can clear one, saying why, and you may set another. If you say where you heard
about ForkYou, that adds one to a count per month and source, with no link to your account. Answers
are written five at a time, so even someone reading the database sees each batch's mix of sources,
not which answer was yours, unless all five chose the same one. It isn't in your export, and it
stays when you delete your account.

The website remembers the last account signed in on a browser, in that browser's own storage, to
name it on the sign-in page ("Last signed in"). It never reaches ForkYou, and anyone using
the same browser can see it.

Users can download everything stored about them, or delete their account and all of it, under
Settings → Your data on the website (`GET /v1/me/export`, `DELETE /v1/me`).

ForkYou staff (a super admin and the admins and moderators appointed,
[ADR 0024](adr/0024-moderation-and-staff.md)) can see a user's coding totals, languages,
activity times, streak and when they were last seen, and the badges and row their public profile
shows (moment badges only while they show them), to review accounts for the leaderboard. They
can't see project names, your time zone, API keys (only how many you have and when one was last
used) or tokens, and every action they take is recorded.

The landing page repeats these promises in "What we count, and what we never see"
(`apps/web/src/components/landing/what-we-count.tsx`). Change both together, so the site never
promises more than the code does.

## Migrating from 1.x

1.x plugins called `/activities/sync`, `/verify-key`, `/user/status` and `/ping`, and signed requests
with a shared secret. Those endpoints now return `410 extension_outdated`, and 1.x API keys no longer
exist. A 2.0 plugin that finds a 1.x-style key (a bare UUID, no `fy_` prefix) should ask the user to
sign in again and create a new key.
