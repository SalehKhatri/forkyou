#!/usr/bin/env node
/**
 * The ADR index and references (CLAUDE.md → Documentation → ADRs):
 * - writes the Active table in docs/adr/README.md from the ADR files' headings, so it can't drift;
 * - finds code comments and docs that cite a replaced ADR number, from the README's Replaced table
 *   (old → new), which `--check` fails on and `--fix` rewrites.
 *
 *   node scripts/adr.mjs           # write the index (part of `pnpm docs:gen`)
 *   node scripts/adr.mjs --check   # index current, no replaced numbers cited (`pnpm docs:check`)
 *   node scripts/adr.mjs --fix     # rewrite replaced numbers to the ADR that replaced them
 */
import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { updateDoc } from "./generated-section.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const ADR_DIR = join(ROOT, "docs", "adr");
const README = join(ADR_DIR, "README.md");

/** An ADR file's number, title, area and status, from its heading and status line. */
export function adrInfo(file, text) {
  const title = /^# (\d{4}): (.+)$/m.exec(text);
  const status = /\*\*Status:\*\* ([^·\n]+)/.exec(text)?.[1]?.trim();
  const area = /\*\*Area:\*\* ([^·\n]+)/.exec(text)?.[1]?.trim();
  if (!title || !status || !area) {
    throw new Error(`${file}: needs "# NNNN: Title" and a "**Status:** … · **Area:** …" line`);
  }
  return { number: title[1] ?? "", title: title[2] ?? "", file, status, area };
}

/** The Active table's Markdown, oldest first. */
export function activeTable(adrs) {
  const rows = [...adrs]
    .sort((a, b) => a.number.localeCompare(b.number))
    .map((a) => `| [${a.number}](${a.file}) | ${a.title} | ${a.area} | ${a.status} |`);
  return ["| ADR | Title | Area | Status |", "| --- | --- | --- | --- |", ...rows].join("\n");
}

/**
 * Old number → the active ADR that holds its decisions now, from the Replaced table, following
 * chains (0017 → 0025 → 0027) to the end.
 */
export function replacements(readme) {
  const direct = new Map();
  const section = readme.split(/^## Replaced\s*$/m)[1] ?? "";
  for (const row of section.split("\n").filter((l) => /^\| \d{4} /.test(l))) {
    const parsed = /^\| (\d{4}) \|.*\|\s*\[(\d{4})\]\([^)]+\)\s*\|$/.exec(row);
    // A row that can't be read would silently stop checking that number.
    if (!parsed) throw new Error(`docs/adr/README.md: can't read Replaced row: ${row}`);
    direct.set(parsed[1], parsed[2]);
  }
  if (direct.size === 0) throw new Error("docs/adr/README.md: no rows in the Replaced table");
  const final = new Map();
  for (const old of direct.keys()) {
    let at = old;
    const seen = new Set();
    while (direct.has(at) && !seen.has(at)) {
      seen.add(at);
      at = direct.get(at) ?? at;
    }
    final.set(old, at);
  }
  return final;
}

/** "ADR 0017", "ADRs 0012, 0017 and 0019", "ADR 0007/0008": a citation and its numbers. */
const CITATION = /\bADRs?\s+(\d{4}(?:(?:,\s*|\s+and\s+|\s*\/\s*)\d{4})*)/g;
/**
 * `text` with each line break and the comment marker after it (`//`, `*`, `#`, `--`) turned into
 * spaces of the same length, so a citation wrapped across lines ("(ADR" then "// 0019)") reads as
 * one, at the same positions as in `text`.
 */
function flatten(text) {
  return text.replace(/\n[ \t]*(?:\/\/|\*(?!\*)|#|--)?[ \t]*/g, (gap) => " ".repeat(gap.length));
}

/** Each number in a citation in `text`, with where it starts (citations may be wrapped). */
function citedNumbers(text) {
  const found = [];
  for (const match of flatten(text).matchAll(CITATION)) {
    const list = match[1] ?? "";
    const listAt = (match.index ?? 0) + match[0].length - list.length;
    for (const n of list.matchAll(/\d{4}/g)) found.push({ n: n[0], at: listAt + (n.index ?? 0) });
  }
  return found;
}
/** A link to an ADR file: `adr/0017-friends.md` or `0017-friends.md` inside docs/adr. */
const LINK = /\b(?:adr\/)?(\d{4})-[a-z0-9-]+\.md\b/g;

/**
 * `text` with every citation of a replaced number rewritten to its replacement (a list that ends
 * up naming one ADR twice names it once), and links to replaced files pointed at the new file.
 * `files` maps a number to its file name.
 */
export function rewrite(text, map, files) {
  const cited = text.replace(CITATION, (whole, list) => {
    const numbers = list.match(/\d{4}/g) ?? [];
    if (!numbers.some((n) => map.has(n))) return whole;
    const next = [...new Set(numbers.map((n) => map.get(n) ?? n))];
    const plural = next.length > 1 ? "ADRs" : "ADR";
    const joined =
      next.length > 1 ? `${next.slice(0, -1).join(", ")} and ${next.at(-1)}` : (next[0] ?? "");
    return `${plural} ${joined}`;
  });
  // What's left is wrapped across lines: swap each number in place (same length, positions kept).
  let unwrapped = cited;
  for (const { n, at } of citedNumbers(cited)) {
    const next = map.get(n);
    if (next) unwrapped = unwrapped.slice(0, at) + next + unwrapped.slice(at + 4);
  }
  return unwrapped.replace(LINK, (whole, number) => {
    const next = map.get(number);
    const file = next && files.get(next);
    return file ? whole.replace(/\d{4}-[a-z0-9-]+\.md/, file) : whole;
  });
}

/** Each place `text` cites a replaced number, as `line: ADR old → new`. */
export function citationsOfReplaced(text, map) {
  const lineOf = (at) => text.slice(0, at).split("\n").length;
  const found = citedNumbers(text)
    .filter(({ n }) => map.has(n))
    .map(({ n, at }) => ({ line: lineOf(at), text: `ADR ${n} → ${map.get(n)}` }));
  for (const match of text.matchAll(LINK)) {
    const n = match[1] ?? "";
    if (map.has(n))
      found.push({ line: lineOf(match.index ?? 0), text: `adr/${n}-… → ${map.get(n)}` });
  }
  return found.sort((a, b) => a.line - b.line).map((f) => `${f.line}: ${f.text}`);
}

/**
 * Tracked files that may cite ADRs: everything but the ADRs themselves, changelogs (history),
 * generated migrations, and this script and its tests, whose examples are old numbers on purpose.
 */
function filesToScan() {
  const self = ["scripts/adr.mjs", "scripts/adr.test.mjs"];
  return execFileSync("git", ["ls-files"], { cwd: ROOT, encoding: "utf8" })
    .split("\n")
    .filter((f) => /\.(ts|tsx|mjs|js|md|grit|json|yml|css|sql|sh|example)$/.test(f))
    .filter((f) => !f.startsWith("docs/adr/") && !f.endsWith("CHANGELOG.md"))
    .filter((f) => !/(^|\/)drizzle\//.test(f) && !self.includes(f));
}

function main(argv) {
  const adrFiles = readdirSync(ADR_DIR).filter((f) => /^\d{4}-.+\.md$/.test(f));
  const adrs = adrFiles.map((f) => adrInfo(f, readFileSync(join(ADR_DIR, f), "utf8")));
  const files = new Map(adrs.map((a) => [a.number, a.file]));
  const check = argv.includes("--check");
  const fresh = updateDoc({
    file: README,
    root: ROOT,
    sections: { "adr-index": activeTable(adrs) },
    check,
  });
  const map = replacements(readFileSync(README, "utf8"));
  let failed = !fresh;
  if (!fresh)
    console.error("docs/adr/README.md: the Active table is out of date. Run pnpm docs:gen.");
  const fix = argv.includes("--fix");
  // Writing the index (docs:gen) needs no scan.
  if (!check && !fix) return 0;
  for (const file of filesToScan()) {
    const path = join(ROOT, file);
    const text = readFileSync(path, "utf8");
    if (fix) {
      const next = rewrite(text, map, files);
      if (next !== text) {
        writeFileSync(path, next);
        console.log(`rewrote ${file}`);
      }
      continue;
    }
    for (const hit of citationsOfReplaced(text, map)) {
      console.error(
        `${file}:${hit} (replaced: cite the new one, or run node scripts/adr.mjs --fix)`,
      );
      failed = true;
    }
  }
  return failed ? 1 : 0;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  process.exit(main(process.argv.slice(2)));
}
