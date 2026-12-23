# Workflow metrics

How well the agent workflow in [CLAUDE.md](../CLAUDE.md) works, measured the same way each time so
a change to the workflow can be judged by its numbers. Like [performance.md](performance.md), this
keeps current numbers only: when a row is measured again, replace **Now** and its source; the old
value stays in git. **Baseline** is fixed: the PRs before #190 brought in today's workflow rules.

## Current numbers

| Metric                                            | Baseline (before #190)                                                         | Now                                                  | Target                | How to measure                                                 | Rule (CLAUDE.md)                                |
| ------------------------------------------------- | ------------------------------------------------------------------------------ | ---------------------------------------------------- | --------------------- | -------------------------------------------------------------- | ----------------------------------------------- |
| Issue opened → closing PR merged                  | 92, 92 and 168 min (#171, #172, #173; filed together, fixed one after another) | Not measured yet                                     | Lower                 | The issue's `createdAt` → its closing PR's `mergedAt`          | Workflow step 2: "Done when" as checks          |
| PR opened → merged                                | 2–15 min (#183–#189)                                                           | Not measured yet                                     | Same                  | The PR's `createdAt` → `mergedAt`                              | Workflow step 8: merge after green CI           |
| Review passes after the first, per PR             | 1 on #184; 0 on #183, #185, #186                                               | 1 on #239 (a blocker); 0 on #240                     | Only for blockers     | Re-checks listed in the PR's Review section                    | Agents → After findings                         |
| `reviewer` run time                               | Not published                                                                  | First runs 1.3–2.4 min, 8–20 tool calls (#239, #240) | ≤ 5 min, none over 15 | The agent's duration and tool calls when it hands back         | Agents: the reviewer reads the diff, no browser |
| UI PRs with no `design-critic` run                | All 4: #183, #185, #186, #189                                                  | Not measured yet                                     | 0                     | UI PRs whose Review section has no `design-critic` verdict     | Agents: `reviews-needed.mjs` decides by path    |
| Asks to the user per issue                        | 3: commit, PR and merge, asked separately (not published)                      | 1 (#239, #240)                                       | 1, "Ship #N?"         | Approval questions per issue in the session                    | Workflow step 8: one checkpoint                 |
| Workflow changes while an issue is open           | 2, while #173 was open: #187, and #188 reverting it 38 min later               | 0                                                    | 0                     | Workflow PRs merged while another issue's PR or branch is open | Workflow: changes only between issues           |
| Bugs the maintainer's own test found after review | 4: #171, #172, #173 and the pin bug #186 fixed                                 | Not measured yet                                     | 0                     | Issues opened for work that had already passed review          | Workflow steps 2 and 6                          |
