import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  ciState,
  nextItem,
  offPlan,
  planItems,
  summarize,
  workingTree,
} from "./session-status.mjs";

const PLAN = `Intro text.

### 3. Planned features

- [x] #39 Badges
- [x] #40 Row styles (needs #39)

### 4. Test site

- [ ] #68 API: invite-only access
- [ ] #69 Web: invite page (needs #68)
- [ ] #71 Run the test site (needs #68, needs #69)
`;

describe("planItems", () => {
  it("reads each item's number, title and needs, in order, ignoring other lines", () => {
    assert.deepEqual(planItems(PLAN), [
      { number: 39, title: "Badges", needs: [] },
      { number: 40, title: "Row styles (needs #39)", needs: [39] },
      { number: 68, title: "API: invite-only access", needs: [] },
      { number: 69, title: "Web: invite page (needs #68)", needs: [68] },
      { number: 71, title: "Run the test site (needs #68, needs #69)", needs: [68, 69] },
    ]);
  });
});

describe("nextItem", () => {
  const items = planItems(PLAN);
  it("is the first open item whose needs are closed", () => {
    assert.equal(nextItem(items, [68, 69, 71])?.number, 68);
  });
  it("skips an open item that needs another open one", () => {
    assert.equal(nextItem(items, [69, 71])?.number, 69);
    const onlyBlocked = [{ number: 69, title: "Web", needs: [68] }];
    assert.equal(nextItem(onlyBlocked, [68, 69]), null);
  });
  it("goes by the issue's state, not the checkbox", () => {
    assert.equal(nextItem(items, [40])?.number, 40);
  });
});

describe("offPlan", () => {
  it("lists open issues not on the plan, lowest first, without the plan itself", () => {
    assert.deepEqual(offPlan(planItems(PLAN), [201, 68, 67, 180, 175]), [175, 180, 201]);
  });
  it("stops at the limit", () => {
    assert.deepEqual(offPlan([], [5, 3, 9, 1], 2), [1, 3]);
  });
});

describe("ciState", () => {
  const done = (conclusion) => ({ status: "COMPLETED", conclusion });
  it("says failing if any check failed, before anything else", () => {
    assert.equal(ciState([done("SUCCESS"), done("FAILURE"), { status: "IN_PROGRESS" }]), "failing");
  });
  it("says running while a check isn't done, and passing when all are", () => {
    assert.equal(ciState([done("SUCCESS"), { status: "QUEUED", conclusion: null }]), "running");
    assert.equal(ciState([done("SUCCESS"), done("SKIPPED"), done("NEUTRAL")]), "passing");
  });
  it("reads status contexts, which have a state instead of a conclusion", () => {
    assert.equal(ciState([{ state: "PENDING" }]), "running");
    assert.equal(ciState([{ state: "ERROR" }]), "failing");
  });
  it("says failing for any other outcome, such as a startup failure or an action required", () => {
    assert.equal(ciState([done("SUCCESS"), done("STARTUP_FAILURE")]), "failing");
    assert.equal(ciState([done("ACTION_REQUIRED")]), "failing");
  });
  it("says none when there are no checks", () => {
    assert.equal(ciState([]), "none");
    assert.equal(ciState(undefined), "none");
  });
});

describe("workingTree", () => {
  it("counts changed and untracked files", () => {
    assert.equal(workingTree(" M a.ts\nA  b.ts\n?? c.md\n"), "2 changed, 1 untracked");
    assert.equal(workingTree("?? c.md\n"), "1 untracked");
    assert.equal(workingTree(""), "clean");
  });
});

describe("summarize", () => {
  const git = { branch: "feat/x\n", porcelain: " M a.ts\n" };
  const plan = JSON.stringify({ body: PLAN });
  const open = JSON.stringify([{ number: 68 }, { number: 180 }]);
  const pr = (state) =>
    JSON.stringify({
      number: 7,
      title: "Add x",
      url: "https://example.com/7",
      state,
      statusCheckRollup: [],
    });

  it("prints the branch, the open PR, the next plan item and the issues off the plan", () => {
    assert.deepEqual(summarize({ ...git, pr: pr("OPEN"), plan, open }), [
      "Branch: feat/x (1 changed)",
      "Open PR: #7 Add x, CI none (https://example.com/7)",
      "Next on the launch plan (#67): #68 API: invite-only access",
      "Open, not on the plan: #180",
    ]);
  });
  it("doesn't call a merged or closed PR open", () => {
    for (const state of ["MERGED", "CLOSED"])
      assert.equal(
        summarize({ ...git, pr: pr(state), plan: null, open: null })[1],
        "Open PR: none for this branch (or gh unavailable)",
      );
  });
  it("prints only what git knows when gh is missing", () => {
    assert.deepEqual(summarize({ ...git, pr: null, plan: null, open: null }), [
      "Branch: feat/x (1 changed)",
      "Open PR: none for this branch (or gh unavailable)",
    ]);
  });
  it("skips output it doesn't understand instead of throwing", () => {
    const odd = { ...git, pr: "not json", plan: JSON.stringify({}), open: JSON.stringify({}) };
    assert.deepEqual(summarize(odd), [
      "Branch: feat/x (1 changed)",
      "Open PR: none for this branch (or gh unavailable)",
    ]);
  });
  it("marks what git couldn't say outside a repository", () => {
    const outside = { branch: null, porcelain: null, pr: null, plan: null, open: null };
    assert.equal(summarize(outside)[0], "Branch: ? (?)");
  });
});
