import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";
import { constraints, erDiagram } from "./gen-data-model.mjs";
import { replaceSection, updateDoc } from "./generated-section.mjs";

const column = (name, type, extra = {}) => ({
  name,
  type,
  primaryKey: false,
  notNull: true,
  ...extra,
});
const table = (name, columns, extra = {}) => ({
  name,
  columns: Object.fromEntries(columns.map((c) => [c.name, c])),
  indexes: {},
  foreignKeys: {},
  compositePrimaryKeys: {},
  uniqueConstraints: {},
  checkConstraints: {},
  ...extra,
});

const snapshot = {
  tables: {
    "public.users": table(
      "users",
      [
        column("id", "uuid", { primaryKey: true, default: "gen_random_uuid()" }),
        column("username", "text"),
        column("created_at", "timestamp with time zone", { default: "now()" }),
      ],
      {
        uniqueConstraints: { u: { name: "users_username_unique", columns: ["username"] } },
        indexes: {
          i: {
            name: "users_username_lower_idx",
            isUnique: false,
            columns: [{ expression: 'lower("username")' }],
          },
        },
      },
    ),
    "public.notes": table(
      "notes",
      [
        column("user_id", "uuid"),
        column("day", "date"),
        column("editor_id", "uuid", { notNull: false }),
      ],
      {
        compositePrimaryKeys: { pk: { name: "notes_pk", columns: ["user_id", "day"] } },
        foreignKeys: {
          a: { tableTo: "users", columnsFrom: ["user_id"] },
          b: { tableTo: "users", columnsFrom: ["editor_id"] },
        },
        checkConstraints: {
          c: { name: "notes_kind", value: `"notes"."day" > '2020-01-01' or "notes"."x" | 1` },
        },
      },
    ),
  },
};

describe("erDiagram", () => {
  const diagram = erDiagram(snapshot);

  it("draws a foreign key as one-to-many, optional when its column can be null", () => {
    assert.match(diagram, /^ {2}users \|\|--o\{ notes : user_id$/m);
    assert.match(diagram, /^ {2}users \|o--o\{ notes : editor_id$/m);
  });

  it("marks primary, foreign and unique keys, composite keys included", () => {
    assert.match(diagram, /^ {4}uuid user_id PK, FK$/m);
    assert.match(diagram, /^ {4}date day PK$/m);
    assert.match(diagram, /^ {4}text username UK$/m);
  });

  it("notes nullable columns and defaults, with types Mermaid accepts", () => {
    assert.match(diagram, /^ {4}uuid editor_id FK "null"$/m);
    assert.match(diagram, /^ {4}timestamptz created_at "default now\(\)"$/m);
  });
});

describe("constraints", () => {
  const rows = constraints(snapshot).split("\n");

  it("lists unique constraints, indexes and checks, without the table prefix in checks", () => {
    assert.deepEqual(rows.slice(2), [
      '| `notes` | `notes_kind` | `check ("day" > \'2020-01-01\' or "x" \\| 1)` |',
      "| `users` | `users_username_unique` | `unique (username)` |",
      '| `users` | `users_username_lower_idx` | `index (lower("username"))` |',
    ]);
  });
});

describe("replaceSection", () => {
  const doc = [
    "hand-written",
    "<!-- generated:x start: run `pnpm docs:gen`, don't edit by hand -->",
    "old",
    "<!-- generated:x end -->",
    "also hand-written",
  ].join("\n");

  it("replaces only the text between the markers", () => {
    assert.equal(replaceSection(doc, "x", "new"), doc.replace("old\n", "\nnew\n\n"));
  });

  it("throws when the markers are missing", () => {
    assert.throws(() => replaceSection("no markers", "x", "new"), /Missing or misplaced markers/);
  });
});

describe("updateDoc", () => {
  const same = (text) => text;
  const file = join(mkdtempSync(join(tmpdir(), "gen-docs-")), "doc.md");
  const doc =
    "<!-- generated:x start: run `pnpm docs:gen`, don't edit by hand -->\n\nnew\n\n<!-- generated:x end -->\n";

  it("with check, reports a stale doc and leaves it alone", () => {
    writeFileSync(file, doc.replace("new", "hand edit"));
    assert.equal(
      updateDoc({ file, root: ".", sections: { x: "new" }, check: true, format: same }),
      false,
    );
    assert.equal(readFileSync(file, "utf8"), doc.replace("new", "hand edit"));
  });

  it("writes the section, after which the check passes", () => {
    updateDoc({ file, root: ".", sections: { x: "new" }, check: false, format: same });
    assert.equal(readFileSync(file, "utf8"), doc);
    assert.equal(
      updateDoc({ file, root: ".", sections: { x: "new" }, check: true, format: same }),
      true,
    );
  });
});
