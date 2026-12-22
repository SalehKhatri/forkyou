import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { activeTable, adrInfo, citationsOfReplaced, replacements, rewrite } from "./adr.mjs";

const README = `## Replaced

| ADR  | Title                  | Replaced by                          |
| ---- | ---------------------- | ------------------------------------ |
| 0007 | Hiding accounts        | [0024](0024-moderation-and-staff.md) |
| 0008 | Seeing why             | [0024](0024-moderation-and-staff.md) |
| 0017 | Friends                | [0025](0025-profiles-and-friends.md) |
| 0025 | Profiles and friends   | [0027](0027-profiles-and-friends.md) |
`;
const map = replacements(README);
const files = new Map([
  ["0024", "0024-moderation-and-staff.md"],
  ["0027", "0027-profiles-and-friends.md"],
]);

describe("adrInfo and activeTable", () => {
  it("reads the number, title, area and status, and lists ADRs oldest first", () => {
    const a = adrInfo(
      "0027-profiles.md",
      "# 0027: Profiles\n\n**Status:** accepted · **Date:** 2026-12-21 · **Area:** profiles\n",
    );
    const b = adrInfo(
      "0010-cards.md",
      "# 0010: Cards\n\n**Status:** accepted · **Area:** sharing\n",
    );
    assert.deepEqual(activeTable([a, b]).split("\n").slice(2), [
      "| [0010](0010-cards.md) | Cards | sharing | accepted |",
      "| [0027](0027-profiles.md) | Profiles | profiles | accepted |",
    ]);
  });
  it("refuses an ADR without its heading or status line", () => {
    assert.throws(() => adrInfo("0030-x.md", "# A title\n"), /needs "# NNNN: Title"/);
  });
});

describe("replacements", () => {
  it("follows a chain of replacements to the active ADR", () => {
    assert.deepEqual(Object.fromEntries(map), {
      "0007": "0024",
      "0008": "0024",
      "0017": "0027",
      "0025": "0027",
    });
  });
});

describe("rewrite", () => {
  it("rewrites a replaced number and leaves current ones alone", () => {
    assert.equal(
      rewrite("// Friends (ADR 0017); cards (ADR 0010).", map, files),
      "// Friends (ADR 0027); cards (ADR 0010).",
    );
  });
  it("names an ADR once when a list's numbers all moved to it", () => {
    assert.equal(rewrite("hidden (ADRs 0007 and 0008)", map, files), "hidden (ADR 0024)");
    assert.equal(rewrite("see ADR 0007/0017", map, files), "see ADRs 0024 and 0027");
  });
  it("points links to a replaced file at the new one", () => {
    assert.equal(
      rewrite("[ADR 0017](adr/0017-friends.md)", map, files),
      "[ADR 0027](adr/0027-profiles-and-friends.md)",
    );
  });
});

describe("wrapped citations", () => {
  it("rewrites and finds a citation split across comment lines", () => {
    const text = "// a switched-off page (ADR\n// 0017). Hidden ones aren't.";
    assert.equal(
      rewrite(text, map, files),
      "// a switched-off page (ADR\n// 0027). Hidden ones aren't.",
    );
    assert.deepEqual(citationsOfReplaced(text, map), ["2: ADR 0017 → 0027"]);
  });
  it("handles a list wrapped after ADRs or mid-way, and a Markdown wrap with no marker", () => {
    const lists = "// (ADRs\n// 0007 and 0017)\n// ADRs 0010,\n// 0008\n[ADR\n0025]";
    assert.equal(
      rewrite(lists, map, files),
      "// (ADRs\n// 0024 and 0027)\n// ADRs 0010,\n// 0024\n[ADR 0027]",
    );
    assert.deepEqual(citationsOfReplaced(lists, map), [
      "2: ADR 0007 → 0024",
      "2: ADR 0017 → 0027",
      "4: ADR 0008 → 0024",
      "6: ADR 0025 → 0027",
    ]);
  });
});

describe("replacements, strictly", () => {
  it("refuses a Replaced row it can't read, rather than skip that number", () => {
    const broken = `${README}| 0009 | Staff roles | 0024 |\n`;
    assert.throws(() => replacements(broken), /can't read Replaced row: \| 0009/);
  });
  it("refuses an index with no Replaced rows", () => {
    assert.throws(() => replacements("## Replaced\n\nNone yet.\n"), /no rows/);
  });
});

describe("citationsOfReplaced", () => {
  it("names the line and the number to use instead", () => {
    const text = "fine (ADR 0010)\n// see ADR 0017\n[x](adr/0008-why.md)";
    assert.deepEqual(citationsOfReplaced(text, map), [
      "2: ADR 0017 → 0027",
      "3: adr/0008-… → 0024",
    ]);
  });
});
