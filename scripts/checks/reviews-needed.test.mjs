import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { forkedRepo, run } from "../git/test-repo.mjs";
import { agentsNeeded, changedSince, commentOnly, reviewProblems } from "./reviews-needed.mjs";

describe("agentsNeeded", () => {
  it("needs only ship-check for docs and the README", () => {
    assert.deepEqual(agentsNeeded(["docs/api.md", "README.md"]), ["ship-check"]);
  });
  it("needs the reviewer for anything else, CLAUDE.md and .claude/ included", () => {
    assert.deepEqual(agentsNeeded(["CLAUDE.md"]), ["reviewer", "ship-check"]);
    assert.deepEqual(agentsNeeded([".claude/agents/reviewer.md"]), ["reviewer", "ship-check"]);
  });
  it("needs the design critic for web source, but not for web tests", () => {
    assert.deepEqual(agentsNeeded(["apps/web/src/components/x.tsx"]), [
      "reviewer",
      "design-critic",
      "ship-check",
    ]);
    assert.deepEqual(agentsNeeded(["apps/web/src/components/x.test.tsx"]), [
      "reviewer",
      "ship-check",
    ]);
  });
  it("needs perf-bench for a busy service, and for an index change in the schema", () => {
    assert.deepEqual(agentsNeeded(["apps/api/src/services/leaderboard.ts"]), [
      "reviewer",
      "perf-bench",
      "ship-check",
    ]);
    const indexChange = '+    index("x_idx").on(t.userId),';
    assert.deepEqual(agentsNeeded(["apps/api/src/db/schema.ts"], indexChange), [
      "reviewer",
      "perf-bench",
      "ship-check",
    ]);
  });
  it("doesn't need perf-bench for a quiet service or a schema change without an index", () => {
    assert.deepEqual(agentsNeeded(["apps/api/src/services/friends.ts"]), [
      "reviewer",
      "ship-check",
    ]);
    const column = '+    note: text("note"),\n context index(\n';
    assert.deepEqual(agentsNeeded(["apps/api/src/db/schema.ts"], column), [
      "reviewer",
      "ship-check",
    ]);
  });
});

describe("reviewProblems", () => {
  const body = (lines) => `## What & why\n\nx\n\n## Review\n\n${lines}\n\n## Checklist\n`;
  const all = [
    "- **reviewer:** ready",
    "- **design-critic:** not needed, because nothing people see changed",
    "- **perf-bench:** not needed, because no query changed",
    "- **ship-check:** passed",
  ].join("\n");

  it("passes a section with a line for each agent", () => {
    assert.deepEqual(reviewProblems(body(all), ["reviewer", "ship-check"]), []);
  });
  it("refuses a needed agent marked not needed", () => {
    assert.deepEqual(reviewProblems(body(all), ["reviewer", "design-critic", "ship-check"]), [
      'Review section: design-critic is needed for these paths (review-flow skill), not "not needed".',
    ]);
  });
  it("counts the template's unfilled placeholder as no line, and n/a for a needed one as wrong", () => {
    const template = all.replace("- **reviewer:** ready", "- **reviewer:** <!-- verdict -->");
    assert.deepEqual(reviewProblems(body(template), ["ship-check"]), [
      "Review section: reviewer's line isn't filled in.",
    ]);
    const na = all.replace("- **reviewer:** ready", "- **reviewer:** n/a");
    assert.deepEqual(reviewProblems(body(na), ["reviewer", "ship-check"]), [
      'Review section: reviewer is needed for these paths (review-flow skill), not "not needed".',
    ]);
  });

  it("refuses a missing line, and a missing section", () => {
    const noPerf = all.replace(/^- \*\*perf-bench.*$/m, "");
    assert.deepEqual(reviewProblems(body(noPerf), ["ship-check"]), [
      "Review section: no line for perf-bench.",
    ]);
    assert.deepEqual(reviewProblems("## What & why\n", ["ship-check"]), [
      "The PR description has no ## Review section.",
    ]);
  });
});

describe("commentOnly", () => {
  const same = (path, before, after) => commentOnly(path, before, after);

  it("is true when only comments change: line, block, JSX and a trailing comment", () => {
    assert.equal(same("a.ts", "// old note\nconst x = 1;\n", "// new note\nconst x = 1;\n"), true);
    assert.equal(
      same("a.ts", "/** old */\nexport const x = 1;", "/**\n * new\n */\nexport const x = 1;"),
      true,
    );
    assert.equal(
      same(
        "a.tsx",
        "const A = () => <p>{/* old */}hi</p>;",
        "const A = () => <p>{/* new */}hi</p>;",
      ),
      true,
    );
    assert.equal(same("a.ts", "f(a ? // old\n  b : c);", "f(a ? // new\n  b : c);"), true);
    const query = (note) => `const q = sql\`select 1\n  -- ${note}\n  from t\`;`;
    assert.equal(same("a.ts", query("old"), query("new")), true);
  });
  it("is false when code changes, however it looks", () => {
    // A private field, a string holding //, JSX text, reordered lines, a comment that swallows code.
    assert.equal(same("a.ts", "class A { #limit = 10; }", "class A { #limit = 1000; }"), false);
    assert.equal(same("a.ts", 'const u = "a // b";', 'const u = "a // c";'), false);
    assert.equal(
      same("a.tsx", "const A = () => <p>see a // b</p>;", "const A = () => <p>see a // c</p>;"),
      false,
    );
    assert.equal(
      same(
        "a.tsx",
        "const A = () => <>\n<B />\n<C />\n</>;",
        "const A = () => <>\n<C />\n<B />\n</>;",
      ),
      false,
    );
    assert.equal(same("a.ts", "/* note */ run();", "/* note run(); */"), false);
    // SQL itself, and a "--" in a template that isn't sql, are still code.
    assert.equal(same("a.ts", "const q = sql`select 1`;", "const q = sql`select 2`;"), false);
    assert.equal(same("a.ts", "const t = `a -- b`;", "const t = `a -- c`;"), false);
    // "--" inside a SQL string, or in a ${…} expression, isn't a comment.
    assert.equal(same("a.ts", "sql`select '-- a'`;", "sql`select '-- b'`;"), false);
    const where = (x) => ["sql`where $", "{i--} and x = ", x, "`;"].join("");
    assert.equal(same("a.ts", where("1"), where("2")), false);
  });
  it("is true when a JSX or SQL comment is deleted outright", () => {
    assert.equal(
      same(
        "a.tsx",
        "const A = () => (\n  <p>\n    {/* note */}\n    <b>hi</b>\n  </p>\n);",
        "const A = () => (\n  <p>\n    <b>hi</b>\n  </p>\n);",
      ),
      true,
    );
    assert.equal(
      same(
        "a.tsx",
        "const A = () => <p>hi {/* note */}there</p>;",
        "const A = () => <p>hi there</p>;",
      ),
      true,
    );
    assert.equal(
      same(
        "a.ts",
        "const q = sql`select 1\n  -- note\n  from t`;",
        "const q = sql`select 1\n  from t`;",
      ),
      true,
    );
  });
  it("is false when deleting a comment changes what JSX or SQL says", () => {
    // Text on lines either side of a JSX comment renders "ab"; joined, it renders "a b".
    assert.equal(
      same(
        "a.tsx",
        "const A = () => <p>\n  a\n  {/* x */}\n  b\n</p>;",
        "const A = () => <p>\n  a\n  b\n</p>;",
      ),
      false,
    );
    // Spaces inside a SQL string are data.
    assert.equal(same("a.ts", "sql`select 'a  b'`;", "sql`select 'a b'`;"), false);
    // So are spaces in a quoted name, and anything in text it can't read safely.
    assert.equal(same("a.ts", 'sql`select "a  b"`;', 'sql`select "a b"`;'), false);
    assert.equal(same("a.ts", "sql`select $$a  b$$`;", "sql`select $$a b$$`;"), false);
    assert.equal(
      same("a.ts", "sql`select E'\\'' || 'a  b'`;", "sql`select E'\\'' || 'a b'`;"),
      false,
    );
    const open = (x) => ["sql`select 'a $", "{v}", x, "'`;"].join("");
    assert.equal(same("a.ts", open("  b"), open(" b")), false);
  });
  it("is false for files it can't compare: CSS, SQL, Markdown, added or deleted ones", () => {
    assert.equal(same("globals.css", ":root { --x: 1; }", ":root { --x: 2; }"), false);
    assert.equal(same("a.sql", "-- old\nselect 1;", "-- new\nselect 1;"), false);
    assert.equal(same("a.md", "# old", "# new"), false);
    assert.equal(same("a.ts", null, "// new"), false);
    assert.equal(same("a.ts", "// old", null), false);
  });
});

describe("changedSince", () => {
  it("counts only the branch's own changes once main has moved past where it left", () => {
    const repo = forkedRepo();
    // Only main changed the web page; the branch changed docs and has one uncommitted file.
    assert.deepEqual(changedSince("main", repo).paths.sort(), ["docs/a.md", "docs/b.md"]);
  });
  it("reads files as they were where the branch left main", () => {
    const repo = forkedRepo();
    assert.equal(changedSince("main", repo).atBase("apps/web/src/page.tsx"), "one\n");
    assert.equal(changedSince("main", repo).atBase("docs/b.md"), null);
  });
  it("says what to pass when the base shares no history with HEAD", () => {
    const repo = forkedRepo();
    run(repo, "git", "checkout", "-q", "--orphan", "lonely");
    run(repo, "git", "commit", "-q", "-m", "lonely");
    assert.throws(
      () => changedSince("main", repo),
      /main isn't a branch or commit that shares history with HEAD/,
    );
  });
});
