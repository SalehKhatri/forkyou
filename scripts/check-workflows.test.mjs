import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { workflowProblems } from "./check-workflows.mjs";

const SHA = "73e46992e05b19abd31f2f3c20e0e7370d762115";
/** A GitHub expression for `inner`, built so it isn't mistaken for a JS template string. */
const expr = (inner) => ["$", "{{ ", inner, " }}"].join("");
const workflow = (steps, head = "permissions:\n  contents: read\n") =>
  `name: CI\non: pull_request\n${head}jobs:\n  check:\n    runs-on: ubuntu-latest\n    steps:\n${steps}\n`;

describe("workflowProblems", () => {
  it("passes a workflow with permissions, pinned actions and documented secrets", () => {
    const steps = [
      "      - uses: actions/checkout@v7",
      "      - uses: docker/build-push-action@v7",
      `      - uses: pnpm/action-setup@${SHA} # v6.1.1`,
      "      - uses: ./.github/actions/local",
      "      - run: curl $HOOK",
      "        env:",
      `          HOOK: ${expr("secrets.API_DEPLOY_HOOK_URL")}`,
      `          TOKEN: ${expr("secrets.GITHUB_TOKEN")}`,
    ].join("\n");
    assert.deepEqual(
      workflowProblems(workflow(steps), "`API_DEPLOY_HOOK_URL`: the deploy hook"),
      [],
    );
  });

  it("refuses a workflow without top-level permissions", () => {
    assert.deepEqual(workflowProblems(workflow("      - run: true", "")), [
      "1: no top-level `permissions:`. Add `permissions: contents: read` (and only what a job needs).",
    ]);
  });

  it("wants a SHA for third-party actions and a major version or SHA for trusted ones", () => {
    const steps = [
      "      - uses: pnpm/action-setup@v6",
      "      - uses: actions/checkout@main",
      "      - uses: docker/login-action@v4.1.0",
    ].join("\n");
    assert.deepEqual(
      workflowProblems(workflow(steps)).map((p) => p.split(": ")[1]?.split(" ")[0]),
      ["pin", "pin", "pin"],
    );
    assert.match(
      workflowProblems(workflow(steps))[0] ?? "",
      /pnpm\/action-setup to a full commit SHA/,
    );
  });

  it("refuses continue-on-error and undocumented secrets, naming the line", () => {
    const steps = [
      "      - run: pnpm test",
      "        continue-on-error: true",
      "        env:",
      `          KEY: ${expr("secrets.NEW_KEY")}`,
    ].join("\n");
    assert.deepEqual(workflowProblems(workflow(steps)), [
      "10: continue-on-error lets a failing step look green. Fix the step instead.",
      "12: secret NEW_KEY isn't in docs/deployment.md. Document its name (in backticks), purpose and where it's set.",
    ]);
  });

  it("counts a secret documented only when it's named in backticks, any spelling of it read", () => {
    const steps = [
      `          A: ${expr("secrets.API")}`,
      `          B: ${expr("secrets['new_key']")}`,
    ].join("\n");
    const docs = "The API answers here; `new_key` is the deploy key.";
    assert.deepEqual(workflowProblems(workflow(steps), docs), [
      "9: secret API isn't in docs/deployment.md. Document its name (in backticks), purpose and where it's set.",
    ]);
  });

  it("catches quoted and expression continue-on-error, and leaves false alone", () => {
    const steps = [
      '        continue-on-error: "true"',
      `        continue-on-error: ${expr("matrix.experimental")}`,
      "        continue-on-error: false",
    ].join("\n");
    assert.deepEqual(
      workflowProblems(workflow(steps)).map((p) => p.split(":")[0]),
      ["9", "10"],
    );
  });

  it("refuses write-all and secrets: inherit", () => {
    const head = "permissions: write-all\n";
    const steps =
      "      - run: true\n  call:\n    uses: ./.github/workflows/x.yml\n    secrets: inherit";
    assert.deepEqual(workflowProblems(workflow(steps, head)), [
      "3: write-all grants everything. List only what the job needs.",
      "11: pass a reusable workflow only the secrets it needs, not inherit.",
    ]);
  });

  it("reads quoted, flow-mapping and job-level uses, and wants digests for docker images", () => {
    const steps = [
      `      - uses: "pnpm/action-setup@${SHA}"`,
      "      - { uses: actions/checkout@v7 }",
      "      - uses: other/action@73e4699",
      "      - uses: docker://alpine:3.20",
      "  call:",
      "    uses: other/repo/.github/workflows/x.yml@v1",
    ].join("\n");
    assert.deepEqual(
      workflowProblems(workflow(steps)).map((p) =>
        p.split(": ")[1]?.split(" ").slice(0, 2).join(" "),
      ),
      ["pin other/action", "pin docker://alpine:3.20", "pin other/repo/.github/workflows/x.yml"],
    );
  });
});
