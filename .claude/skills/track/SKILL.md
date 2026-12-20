---

name: track
description: Keeps GitHub's issues in step with what has shipped. After a PR merges, closes the issues it finished, ticks them on the launch plan, and says what's next in the plan's order. Also audits the plan for issues left open after their work merged. Use after merging a PR, when asked what's next, or when asked whether the issues are up to date.
---

# track

The launch plan is tracking issue #67: ForkYou 2.0's work in the order it's planned, as a
checklist of issues (`- [ ] #54 …`). Issues that stay open after their work merged make the plan
lie about what's left. This skill keeps it true.

Every write to GitHub is public and notifies people, so the user sees it before it happens: "Ship
#N?" lists the issues the PR will close (CLAUDE.md → Workflow step 8), and that yes covers closing
them, with a comment linking the PRs, and ticking them on the plan. Anything beyond that list (an
issue the PR didn't name, any other edit to the plan) still needs asking first.

## After a PR merges

1. **Find what it finished.**

   ```bash
   gh pr view <n> --json title,body,closingIssuesReferences,mergedAt,mergeCommit
   ```

   `Closes #N` in the body closes the issue on merge by itself. An issue the PR finished without
   one (or the last of several PRs for one issue) needs closing by hand: read the issue to check
   every part of it is done, then close it with a comment that links each PR that did the work.

   ```bash
   gh issue close <N> --comment "Done in #131 (the ADR), #132 (the API) and #133 (the web)."
   ```

   If part of the issue isn't done, leave it open and comment what's left instead.

2. **Tick it on the plan.** Edit only the checkbox, never the rest of the body:

   ```bash
   T=$(mktemp -d)
   gh issue view 67 --json body -t '{{.body}}' > "$T/before.md"   # exact: -q would add a newline
   sed -E 's/^- \[ \] #(42)( |$)/- [x] #\1\2/' "$T/before.md" > "$T/plan.md"   # 42: the issue's number
   diff "$T/before.md" "$T/plan.md"                 # only the expected lines
   gh issue edit 67 --body-file "$T/plan.md"
   ```

3. **Say what's next:** the first item in the plan's order whose issue is still open and whose
   dependencies are done ("needs #94" in its line). Go by the issues' state, not the checkboxes,
   which may be behind: if they disagree, run the Audit below first. Name anything open that
   isn't on the plan but blocks it, and open Dependabot PRs (`gh pr list --author app/dependabot`).

## Audit

Run this when asked whether the issues are up to date, or before planning what's next:

```bash
gh issue view 67 --json body -t '{{.body}}' | grep -oE '^- \[[ x]\] #[0-9]+'
gh issue list --state all --limit 200 --json number,state,title
```

For each plan item, compare its checkbox with the issue's state:

- **Ticked but open, or closed but unticked:** fix the one that's wrong.
- **Open, but merged PRs look like they finished it:** `gh pr list --state merged --search "<N>"`.
  Read the issue and the PRs, then list it for the user and close it as above only after they
  say yes (it wasn't in a "Ship #N?"), or report what's missing.
- **Closed as not planned:** leave it unticked and say so.

Report a table: issue, title, state, plan checkbox, what you changed.

## Rules

- Close only what is really done, and only what "Ship #N?" listed; ask before anything else.
- Never edit an issue's description beyond the checkbox, and never reopen, relabel or delete
  issues unless the user asks.
- Comments link the PRs; they don't describe unfixed security problems or anything private.
