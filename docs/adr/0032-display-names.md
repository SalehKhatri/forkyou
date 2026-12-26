# 0032: Display names, and a welcome step after the first sign-in

**Status:** accepted · **Date:** 2026-12-26 · **Area:** profiles · Replaces ADR 0031: the welcome
step comes back on any page until it's done (decision 2), and the "where you heard" count promises
only what it can keep (decision 7).

## Context

Today the first GitHub login creates an account and drops you on your profile, with no moment to
say who you are. The name GitHub gives us (`users.name`) is private: only you, in the account menu,
and staff see it, and every login overwrites it. Boards and profiles show only the username, which
is identity: it's in URLs and staff tools, and it can't change here. A display name is the first
free text other people would see, and [ADR 0026](0026-badges-rows-and-time-zone.md) kept rows to
presets so that nothing typed needs moderation. So it needs rules, a way for staff to undo one, and
a clear answer to who sees it. The same step is the place to confirm the time zone, help set up the
editor and ask how people found ForkYou, each optional and each saying who sees it.

## Decisions

1. **A display name is opt-in and stored apart from GitHub's name.** A new nullable
   `users.display_name`, null until you save one. GitHub's `name` stays private and keeps being
   overwritten at login. Clearing your display name sets it back to null.
2. **A welcome step, until it's done.** While an account's new `users.welcomed_at` is null, any
   signed-in page sends it to `/welcome` and back afterwards: new accounts, and existing ones once.
   Pages that need no account (the landing page, boards, profiles), signing in and out, and
   `/welcome` itself don't. Every question is optional and says who sees its
   answer. Save and Skip both set `welcomed_at`; Skip saves nothing. Then it goes on to connecting
   your editor if you have no API key, otherwise to where you were headed. It holds:
   - your **display name**, prefilled with GitHub's name or else the username;
   - your **time zone**, shown and not editable ("follows your device"). The page makes the same
     `/v1/me/stats?tz=` request your profile does, so the zone is saved by
     [ADR 0026](0026-badges-rows-and-time-zone.md)'s rule and only you see it. This saves it before
     your first upload, so first badges and streak days don't fall back to UTC;
   - **which editor you use**, a tap-only pick that chooses the install step next and isn't saved;
   - your existing **privacy switches** (Settings → Privacy), with what each shows: nothing new is
     collected;
   - **where you heard about ForkYou**, new accounts only (decision 7).
3. **Rules: 1 to 40 characters of plain text, not unique.** Trimmed, with runs of spaces made one.
   Letters, numbers, marks, spaces and punctuation only: no control or invisible formatting
   characters (which could reorder or hide text), no line breaks, and nothing that reads as a
   link (`://`, `www.`). The rules live in `packages/shared`, so the web and the API check the same
   thing. Not unique, since the username already is.
4. **Shown on your profile and your board rows, always beside your username.** The profile header,
   and rows on the public board, the friends board, Your spot and Your friends. Never alone, so
   nobody can pass as someone else. Not on share cards ([ADR 0010](0010-share-cards.md)) or the
   "coding now" list, which stay usernames only. A staff-hidden account's name shows nowhere public,
   like the rest of it.
5. **Staff can reset one, audited.** Anyone with `moderate`
   ([ADR 0024](0024-moderation-and-staff.md)) can clear a display name, with a reason, recorded in
   `admin_actions`. The user may set a new one; hiding the account stays the answer to repeated
   abuse.
6. **Additive contract, cached boards cleared.** `displayName` (string or null) is a new optional
   field wherever a username is shown with it. `PATCH /v1/me/settings` takes `displayName` (null
   clears it), and a welcome endpoint sets `welcomed_at`. A change clears the boards' and profile's
   caches, as a row change does. The data export includes both fields; `docs/extensions.md` →
   Privacy and the landing page's "Who sees what" table get a row for it.
7. **Where you heard about ForkYou is an anonymous tally.** Tap-only presets, no free text. The
   answer adds one to a count per month and source in a new `signup_sources` table that holds no
   user id. Answers wait in the API's memory and are written only five at a time, in one statement,
   so someone reading the database sees a batch, never one answer beside the account it came from
   (unless all five chose the same source); no page or staff tool shows any answer. Answers still
   waiting when the API stops are lost. It isn't in the data export (nothing in it is yours) and
   outlives account deletion. It counts once, only when the request
   that sets `welcomed_at` from null succeeds. Staff with `review` see the monthly totals, with any
   count under 5 shown as "fewer than 5", so a quiet month can't point to one account. No referrer
   URLs, campaign tags or third-party tools. `docs/extensions.md` → Privacy says what it counts.

## Why

- **Opt-in, apart from GitHub's name:** showing GitHub's name publicly by default would publish
  something people never chose to share here. Keeping the columns apart also means a login never
  undoes what you typed.
- **Until it's done, for existing accounts too:** everyone gets the same moment to choose, and a
  single timestamp costs one nullable column. Coming back on any page means a closed tab doesn't
  skip it for a month of sessions; Skip keeps it from being a wall. ADR 0031 asked only right after
  signing in, and this replaces that.
- **Profiles and rows, not cards:** a name on the board is where people look for each other, and the
  username beside it keeps identity clear. Share cards leave the site, so they keep the one name
  that can't be changed to anything.
- **Rules over review:** a short, plain-text name with no links or hidden characters removes the
  worst abuse without a queue; the audited reset covers the rest. The cost is that some scripts
  and emoji-only names aren't allowed.
- **A tally, not an answer per person:** knowing which places bring people helps the project grow,
  but no feature needs to know where any one person came from. A count with no user id gives the
  first without the second. A count written at the moment of each answer can still be lined up
  with the account written just before it, so answers are written in batches. The costs: it can't
  be broken down further later, a few answers are lost at each restart, and each batch's mix of
  sources stays visible to someone reading the database, so a batch where all five agree shows all
  five. ADR 0031 wrote each answer at once and promised nobody could ever see it; this says what a
  batch can keep.
- **Time zone shown, not edited:** the latest browser wins under ADR 0026, so an edit here would be
  overwritten at the next profile visit. The cost is that someone whose device reports the wrong
  zone fixes it there, not here.
- **No other questions:** each one needs a feature that uses it, and nothing is collected "just in
  case". A weekly goal, for one, comes with the goal feature that shows it.
