import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { addedLines, findProblems, mask, messageLines } from "./check-private.mjs";

// Secret-shaped examples are put together at run time, so this file never contains one and the
// commit hook it tests doesn't block it.
const at = (text) => [{ file: "a.ts", line: 1, text }];
const join = (...parts) => parts.join("");
const kinds = (text, options) => findProblems(at(text), options).map((p) => p.kind);

describe("findProblems", () => {
  it("catches API keys and tokens by their shape", () => {
    assert.deepEqual(kinds(`const key = "fy_${"a".repeat(43)}";`), ["ForkYou API key"]);
    assert.deepEqual(kinds(`token: ghp_${"A1".repeat(18)}`), ["GitHub token"]);
    assert.deepEqual(kinds(join("-----BEGIN OPENSSH ", "PRIVATE KEY-----")), ["private key"]);
    assert.deepEqual(kinds(join("GITHUB_CLIENT_", "SECRET=0123456789abcdef0123")), [
      "client secret",
    ]);
    assert.deepEqual(kinds(join('"client_', 'secret": "0123456789abcdef0123"')), ["client secret"]);
    assert.deepEqual(kinds(join("xoxb-", "1234567890-abcdefghij")), ["Slack token"]);
  });

  it("leaves placeholders and empty settings alone", () => {
    assert.deepEqual(kinds("Authorization: Bearer fy_example"), []);
    assert.deepEqual(kinds("GITHUB_CLIENT_SECRET="), []);
    assert.deepEqual(kinds("GITHUB_CLIENT_SECRET=<from GitHub>"), []);
    assert.deepEqual(kinds("GITHUB_CLIENT_SECRET=your_github_client_secret"), []);
    assert.deepEqual(kinds("postgres://user:password@db.example.com/app"), []);
  });

  it("allows passwords in URLs only for local hosts and placeholders", () => {
    assert.deepEqual(kinds("postgres://forkyou:forkyou@localhost:5432/forkyou_v2"), []);
    assert.deepEqual(kinds("postgres://forkyou:forkyou@postgres:5432/forkyou_v2"), []);
    // biome-ignore lint/suspicious/noTemplateCurlyInString: a shell placeholder, on purpose
    assert.deepEqual(kinds("postgres://app:${PASSWORD}@db.example.com/app"), []);
    assert.deepEqual(kinds(join("postgres://app:", "hunter22@db.example.com/app")), [
      "password in a URL",
    ]);
  });

  it("catches private terms in any case, except inside allowed text", () => {
    const options = { terms: ["Ada", "ada@example.com"], allow: ["github.com/ada/forkyou"] };

    assert.deepEqual(kinds("thanks ADA for the report", options), ["private term"]);
    assert.deepEqual(kinds("mail ada@example.com", options), ["private term", "private term"]);
    assert.deepEqual(kinds("see https://github.com/ada/forkyou/issues", options), []);
  });

  it("never reports more than the start of what it found", () => {
    const [problem] = findProblems(at(`ghp_${"Z".repeat(36)}`));

    assert.equal(problem?.found, "ghp_ZZ…");
    assert.equal(mask("abc"), "…");
  });
});

describe("messageLines", () => {
  it("skips comments, trailers and the diff below the scissors line", () => {
    const message = [
      "fix: a thing",
      "",
      "Signed-off-by: Ada <ada@example.com>",
      "# Please enter the commit message",
      "# ------------------------ >8 ------------------------",
      "-removed line naming ada@example.com",
    ].join("\n");

    assert.deepEqual(messageLines(message), [
      { file: "commit message", line: 1, text: "fix: a thing" },
      { file: "commit message", line: 2, text: "" },
    ]);
  });
});

describe("addedLines", () => {
  it("reads an added line that starts with ++ as content, not a file header", () => {
    const diff = ["--- a/a.ts", "+++ b/a.ts", "@@ -0,0 +1,2 @@", "+++ secret-host", "+next"].join(
      "\n",
    );

    assert.deepEqual(addedLines(diff), [
      { file: "a.ts", line: 1, text: "++ secret-host" },
      { file: "a.ts", line: 2, text: "next" },
    ]);
  });

  it("lists only added lines, with their file and new line number", () => {
    const diff = [
      "diff --git a/a.ts b/a.ts",
      "--- a/a.ts",
      "+++ b/a.ts",
      "@@ -3,0 +4,2 @@",
      "+first",
      "+second",
      "diff --git a/gone.ts b/gone.ts",
      "--- a/gone.ts",
      "+++ /dev/null",
      "@@ -1 +0,0 @@",
      "-removed",
    ].join("\n");

    assert.deepEqual(addedLines(diff), [
      { file: "a.ts", line: 4, text: "first" },
      { file: "a.ts", line: 5, text: "second" },
    ]);
  });
});
