#!/usr/bin/env node
/**
 * Writes the generated part of docs/data-model.md (the ER diagram, every column, index and check)
 * from the latest Drizzle snapshot in apps/api/drizzle/meta, so the doc can't drift from the
 * schema. The snapshot is plain JSON: this needs no build and no database.
 *
 *   node scripts/gen-data-model.mjs          # rewrite the section
 *   node scripts/gen-data-model.mjs --check  # exit 1 if the doc is out of date (pnpm lint:ci)
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { updateDoc } from "./generated-section.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const META = join(ROOT, "apps/api/drizzle/meta");
const DOC = join(ROOT, "docs/data-model.md");

/** Mermaid attribute types can't contain spaces. */
const TYPES = { "timestamp with time zone": "timestamptz", "double precision": "float8" };
const shortType = (type) => TYPES[type] ?? type.replaceAll(" ", "_");

/** The latest snapshot, the one the journal's last migration wrote. */
export function latestSnapshot(meta = META) {
  const journal = JSON.parse(readFileSync(join(meta, "_journal.json"), "utf8"));
  const last = journal.entries.at(-1);
  const id = String(last.idx).padStart(4, "0");
  return JSON.parse(readFileSync(join(meta, `${id}_snapshot.json`), "utf8"));
}

const tablesOf = (snapshot) =>
  Object.values(snapshot.tables).sort((a, b) => a.name.localeCompare(b.name));

/** Column names in the table's primary key, single or composite. */
function primaryKey(table) {
  const composite = Object.values(table.compositePrimaryKeys)[0];
  if (composite) return new Set(composite.columns);
  return new Set(
    Object.values(table.columns)
      .filter((c) => c.primaryKey)
      .map((c) => c.name),
  );
}

/** Columns with a single-column unique constraint. */
function uniqueColumns(table) {
  const unique = new Set(
    Object.values(table.columns)
      .filter((c) => c.isUnique)
      .map((c) => c.name),
  );
  for (const u of Object.values(table.uniqueConstraints)) {
    if (u.columns.length === 1) unique.add(u.columns[0]);
  }
  return unique;
}

/** A Mermaid erDiagram of every table, column and foreign key. */
export function erDiagram(snapshot) {
  const lines = ["```mermaid", "erDiagram"];
  for (const table of tablesOf(snapshot)) {
    for (const fk of Object.values(table.foreignKeys)) {
      const nullable = fk.columnsFrom.some((name) => !table.columns[name]?.notNull);
      lines.push(
        `  ${fk.tableTo} ${nullable ? "|o" : "||"}--o{ ${table.name} : ${fk.columnsFrom.join("_")}`,
      );
    }
  }
  for (const table of tablesOf(snapshot)) {
    const pk = primaryKey(table);
    const unique = uniqueColumns(table);
    const foreign = new Set(Object.values(table.foreignKeys).flatMap((fk) => fk.columnsFrom));
    lines.push(`  ${table.name} {`);
    for (const c of Object.values(table.columns)) {
      const keys = [
        pk.has(c.name) && "PK",
        foreign.has(c.name) && "FK",
        unique.has(c.name) && "UK",
      ];
      const notes = [!c.notNull && "null", c.default !== undefined && `default ${c.default}`];
      const key = keys.filter(Boolean).join(", ");
      const note = notes.filter(Boolean).join(", ").replaceAll('"', "'");
      lines.push(
        `    ${[shortType(c.type), c.name, key, note && `"${note}"`].filter(Boolean).join(" ")}`,
      );
    }
    lines.push("  }");
  }
  lines.push("```");
  return lines.join("\n");
}

const code = (text) => `\`${text.replaceAll("|", "\\|")}\``;

/** A table of every index, unique constraint and check, which the diagram can't show. */
export function constraints(snapshot) {
  const rows = [];
  for (const table of tablesOf(snapshot)) {
    for (const u of Object.values(table.uniqueConstraints)) {
      rows.push([table.name, u.name, `unique (${u.columns.join(", ")})`]);
    }
    for (const i of Object.values(table.indexes)) {
      const columns = i.columns.map((c) => c.expression).join(", ");
      const where = i.where ? ` where ${i.where}` : "";
      rows.push([table.name, i.name, `${i.isUnique ? "unique " : ""}index (${columns})${where}`]);
    }
    for (const c of Object.values(table.checkConstraints)) {
      rows.push([table.name, c.name, `check (${c.value.replaceAll(`"${table.name}".`, "")})`]);
    }
  }
  return [
    "| Table | Name | Definition |",
    "| ----- | ---- | ---------- |",
    ...rows.map(([table, name, def]) => `| ${code(table)} | ${code(name)} | ${code(def)} |`),
  ].join("\n");
}

export function main(args) {
  const check = args.includes("--check");
  const snapshot = latestSnapshot();
  const upToDate = updateDoc({
    file: DOC,
    root: ROOT,
    check,
    sections: {
      "data-model-diagram": erDiagram(snapshot),
      "data-model-constraints": constraints(snapshot),
    },
  });
  if (!upToDate) {
    console.error("docs/data-model.md is out of date with the schema: run `pnpm docs:gen`.");
    return 1;
  }
  return 0;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  process.exit(main(process.argv.slice(2)));
}
