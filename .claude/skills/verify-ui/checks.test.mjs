import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  composite,
  contrastRatio,
  durationsMs,
  elementLabel,
  headingProblems,
  isLinkInText,
  motionProblems,
  requiredContrast,
  sizeChanges,
  tooSmallToTap,
  widthsEvery,
} from "./checks.mjs";

const black = { r: 0, g: 0, b: 0, a: 1 };
const white = { r: 255, g: 255, b: 255, a: 1 };

describe("contrastRatio", () => {
  it("is 21 for black on white, either way round", () => {
    assert.equal(contrastRatio(black, white).toFixed(2), "21.00");
    assert.equal(contrastRatio(white, black).toFixed(2), "21.00");
  });
  it("matches WCAG's figure for #767676 on white, the lightest grey that passes", () => {
    const grey = { r: 0x76, g: 0x76, b: 0x76, a: 1 };
    assert.equal(contrastRatio(grey, white).toFixed(2), "4.54");
  });
});

describe("composite", () => {
  it("draws half-transparent black over white as mid grey", () => {
    assert.deepEqual(composite({ ...black, a: 0.5 }, white), { r: 128, g: 128, b: 128, a: 1 });
  });
});

describe("requiredContrast", () => {
  it("asks 4.5 of body text, 3 of 24 px text and of 18.66 px bold", () => {
    assert.deepEqual(
      [requiredContrast(16, 400), requiredContrast(24, 400), requiredContrast(19, 700)],
      [4.5, 3, 3],
    );
  });
  it("asks 4.5 of 19 px text that isn't bold", () => {
    assert.equal(requiredContrast(19, 600), 4.5);
  });
});

describe("headingProblems", () => {
  it("finds nothing in h1, h2, h3, h2", () => {
    assert.deepEqual(headingProblems([1, 2, 3, 2]), []);
  });
  it("reports a skipped level, a missing h1 and a second h1", () => {
    assert.deepEqual(headingProblems([1, 2, 4]), ["h2 is followed by h4"]);
    assert.deepEqual(headingProblems([2, 3]), ["no h1"]);
    assert.deepEqual(headingProblems([1, 1]), ["2 h1s"]);
  });
  it("finds nothing on a page without headings", () => {
    assert.deepEqual(headingProblems([]), []);
  });
});

describe("tooSmallToTap", () => {
  it("passes 44 × 44 and fails 43.4 wide or 32 high", () => {
    assert.deepEqual(
      [tooSmallToTap(44, 44), tooSmallToTap(43.4, 60), tooSmallToTap(100, 32)],
      [false, true, true],
    );
  });
});

describe("isLinkInText", () => {
  it("exempts an inline link with other text around it", () => {
    const link = { tag: "a", display: "inline", ownText: "the docs", parentText: "Read the docs." };
    assert.equal(isLinkInText(link), true);
  });
  it("doesn't exempt a link that is all of its parent, or a block link, or a button", () => {
    const base = { tag: "a", display: "inline", ownText: "Settings", parentText: " Settings " };
    assert.equal(isLinkInText(base), false);
    assert.equal(isLinkInText({ ...base, display: "flex", parentText: "Go to Settings" }), false);
    assert.equal(isLinkInText({ ...base, tag: "button", parentText: "Go to Settings" }), false);
  });
});

describe("durationsMs", () => {
  it("reads seconds and milliseconds from a computed list", () => {
    assert.deepEqual(durationsMs("0.2s, 150ms, 0s"), [200, 150, 0]);
  });
});

describe("motionProblems", () => {
  it("reports only animations over 10 ms", () => {
    const seen = [
      { what: "fade on <div>", ms: 200 },
      { what: "pop on <span>", ms: 10 },
      { what: "spin on <svg>", ms: 0.01 },
    ];
    assert.deepEqual(motionProblems(seen), ["fade on <div> runs 200ms"]);
  });
});

describe("sizeChanges", () => {
  const before = { ".card": [{ width: 300, height: 180 }] };
  it("finds nothing when the box keeps its size", () => {
    assert.deepEqual(sizeChanges("week", before, { ".card": [{ width: 300, height: 180.4 }] }), []);
  });
  it("names a box by its heading when it has one", () => {
    const named = { "main section": [{ name: "Day by day", width: 312, height: 790 }] };
    const later = { "main section": [{ name: "Day by day", width: 312, height: 860 }] };
    assert.deepEqual(sizeChanges("30 days", named, later), [
      'main section "Day by day": 312×790px, 312×860px after 30 days',
    ]);
  });
  it("reports a box that grew, and one that disappeared", () => {
    assert.deepEqual(sizeChanges("week", before, { ".card": [{ width: 300, height: 212 }] }), [
      ".card: 300×180px, 300×212px after week",
    ]);
    assert.deepEqual(sizeChanges("month", before, { ".card": [] }), [
      ".card: 1 visible, 0 after month",
    ]);
  });
});

describe("widthsEvery", () => {
  it("steps from 320 and always ends at 1440", () => {
    const widths = widthsEvery(400);
    assert.deepEqual(widths, [320, 720, 1120, 1440]);
  });
  it("refuses a step that isn't a positive number", () => {
    assert.throws(() => widthsEvery(Number.NaN), /positive number/);
  });
});

describe("elementLabel", () => {
  it("names an element by its tag and first two classes", () => {
    assert.equal(elementLabel("DIV", " card  grid gap-2 "), "<div.card.grid>");
    assert.equal(elementLabel("SPAN", ""), "<span>");
  });
});
