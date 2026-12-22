import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { commentProblems } from "./check-comments.mjs";

const errorsIn = (source, path = "a.ts") => commentProblems(path, source).errors;
const warningsIn = (source, path = "a.ts") => commentProblems(path, source).warnings;
const firstWords = (problems) => problems.map((p) => p.split(". ")[0]);

describe("commentProblems", () => {
  it("passes a file that follows the rule", () => {
    const source = [
      "/** Friends (ADR 0027). */",
      "",
      "/** Not locked: a request that read the old link still lands. */",
      "export function linkOwner() {}",
    ].join("\n");
    assert.deepEqual(commentProblems("a.ts", source), { errors: [], warnings: [] });
  });

  it("fails a second ADR citation, naming every line", () => {
    const source = "/** Friends (ADR 0027). */\nconst a = 1;\n// Hidden (ADR 0024).\n";
    assert.deepEqual(firstWords(errorsIn(source)), ["3: 2 ADR citations (lines 1, 3)"]);
  });

  it("fails AGENTS.md and CLAUDE.md in comments, never in strings", () => {
    const source = '// See AGENTS.md → API.\nconst hint = "CLAUDE.md → Agents";\n';
    assert.deepEqual(firstWords(errorsIn(source)), [
      "1: a comment points to AGENTS.md or CLAUDE.md",
    ]);
  });

  it("fails history words, but not a purpose after 'be'", () => {
    const source = [
      "// This used to retry.",
      "// Previously a list.",
      "// Changed in #12.",
      "// So it can't be used to tell them apart.",
    ].join("\n");
    assert.deepEqual(
      errorsIn(source).map((e) => e.split(" describes")[0]),
      ['1: "This used to"', '2: "Previously"', '3: "Changed in #1"'],
    );
  });

  it("finds comments inside JSX, but not comment-like JSX text", () => {
    const source = "const A = () => <p>see a // used to<b>{/* Was AGENTS.md */}</b></p>;";
    assert.deepEqual(firstWords(errorsIn(source, "a.tsx")), [
      "1: a comment points to AGENTS.md or CLAUDE.md",
    ]);
  });

  it("fails an exported function's doc over 2 lines, declared or as a const", () => {
    const doc = "/**\n * One.\n * Two.\n * Three.\n */\n";
    const source = `${doc}export function f() {}\n${doc}export const g = () => 1;\n`;
    assert.deepEqual(firstWords(errorsIn(source)), [
      "1: f's doc comment is 3 lines",
      "7: g's doc comment is 3 lines",
    ]);
  });

  it("exempts a file header, internal functions and other exports", () => {
    const long = "/**\n * One.\n * Two.\n * Three.\n */\n";
    const source = `${long}\nexport function f() {}\n${long}function g() {}\n${long}export const N = 1;\n`;
    assert.deepEqual(errorsIn(source), []);
  });

  it("warns on a doc that mostly repeats the name, and on status-code lists", () => {
    const source = [
      "/** Gets the friend ids. */",
      "export function getFriendIds() {}",
      "/** Refuses with 404 when missing, 409 when taken. */",
      "export function claim() {}",
    ].join("\n");
    assert.deepEqual(firstWords(warningsIn(source)), [
      "1: getFriendIds's doc comment mostly repeats its name",
      "3: claim's doc comment lists HTTP status codes",
    ]);
  });

  it("passes its own source", () => {
    const self = readFileSync(new URL("./check-comments.mjs", import.meta.url), "utf8");
    assert.deepEqual(errorsIn(self, "check-comments.mjs"), []);
  });

  it("counts ADR lists and citations split across lines", () => {
    assert.deepEqual(firstWords(errorsIn("// Friends and staff (ADRs 0024 and 0027).\n")), [
      "1: 2 ADR citations (lines 1, 1)",
    ]);
    assert.deepEqual(firstWords(errorsIn("/** Friends (ADR\n * 0027), staff (ADR 0024). */\n")), [
      "1: 2 ADR citations (lines 1, 1)",
    ]);
    assert.deepEqual(firstWords(errorsIn("// Friends (ADR\n// 0027) and hides (ADR 0024).\n")), [
      "2: 2 ADR citations (lines 2, 2)",
    ]);
  });

  it("reads present-tense uses of 'used to' and 'previously' as no history", () => {
    const source = [
      "// The key is used to sign the cookie.",
      "// The hash used to look up a link.",
      "/** It can't be",
      " * used to tell them apart. */",
      "// Keeps the previously current section marked.",
    ].join("\n");
    assert.deepEqual(errorsIn(source), []);
  });

  it("never reads JSX text after an element or expression as a comment", () => {
    const source = [
      "const A = () => <p>{x} // used to</p>;",
      "const B = () => <a>{proto}//previously.example.com</a>;",
      "const C = () => <p><b>hi</b> // see CLAUDE.md</p>;",
      "const D = () => <p> // it used to</p>;",
    ].join("\n");
    assert.deepEqual(errorsIn(source, "a.tsx"), []);
  });

  it("checks only an export's own doc, an overloaded name once", () => {
    const long = "/**\n * One.\n * Two.\n * Three.\n */\n";
    const source = [
      `${long}const internal = 1;`,
      "export function a() {",
      `  ${long}  return 1;`,
      "}",
      "export function b() {}",
      `${long}export function c(x: string): void;`,
      `${long}export function c(x: number): void;`,
      "export function c(x: unknown) {}",
    ].join("\n");
    assert.deepEqual(firstWords(errorsIn(source)), ["16: c's doc comment is 3 lines"]);
  });

  it("checks default exports, declared or as an arrow function", () => {
    const long = "/**\n * One.\n * Two.\n * Three.\n */\n";
    assert.deepEqual(firstWords(errorsIn(`const a = 1;\n${long}export default function () {}\n`)), [
      "2: the default export's doc comment is 3 lines",
    ]);
    assert.deepEqual(firstWords(errorsIn(`const a = 1;\n${long}export default () => 1;\n`)), [
      "2: the default export's doc comment is 3 lines",
    ]);
  });
});
