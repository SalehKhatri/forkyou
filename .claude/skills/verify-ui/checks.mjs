/**
 * The rules behind sweep.mjs's checks, as pure functions so they're tested (`pnpm test:scripts`).
 * sweep.mjs also runs them inside the page: each is self-contained (no imports, no outside names
 * but each other), so their source can be pasted into the page as it is.
 */

/** WCAG relative luminance of an sRGB colour with 0–255 channels. */
export function luminance({ r, g, b }) {
  const lin = (c) => {
    const s = c / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

/** WCAG contrast ratio between two opaque colours, from 1 to 21. */
export function contrastRatio(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/** A colour with alpha (0–1) drawn over an opaque one. */
export function composite(top, under) {
  const mix = (t, u) => Math.round(t * top.a + u * (1 - top.a));
  return { r: mix(top.r, under.r), g: mix(top.g, under.g), b: mix(top.b, under.b), a: 1 };
}

/** The contrast WCAG asks for: 3:1 for large text (24 px, or 18.66 px bold), else 4.5:1. */
export function requiredContrast(fontSizePx, fontWeight) {
  const large = fontSizePx >= 24 || (fontSizePx >= 18.66 && fontWeight >= 700);
  return large ? 3 : 4.5;
}

/**
 * What's wrong with a page's headings, given their levels in document order: none, or more than
 * one, `h1`, and any step down of more than one level (an `h2` followed by an `h4`).
 */
export function headingProblems(levels) {
  const problems = [];
  const h1s = levels.filter((l) => l === 1).length;
  if (levels.length > 0 && h1s === 0) problems.push("no h1");
  if (h1s > 1) problems.push(`${h1s} h1s`);
  for (let i = 1; i < levels.length; i++) {
    const [before, now] = [levels[i - 1], levels[i]];
    if (now > before + 1) problems.push(`h${before} is followed by h${now}`);
  }
  return problems;
}

/** Whether a control is smaller than a fingertip (44 × 44 px) either way. */
export function tooSmallToTap(width, height, min = 44) {
  return width < min - 0.5 || height < min - 0.5;
}

/**
 * A link inside running text ("read the docs" in a sentence) is exempt from the tap-target size:
 * WCAG exempts it, and padding it would break the line. It's inline and its parent has other text.
 */
export function isLinkInText({ tag, display, ownText, parentText }) {
  return tag === "a" && display === "inline" && parentText.trim().length > ownText.trim().length;
}

/** The durations in a computed `animation-duration` or `transition-duration`, in ms. */
export function durationsMs(value) {
  return value
    .split(",")
    .map((d) => d.trim())
    .map((d) => (d.endsWith("ms") ? Number.parseFloat(d) : Number.parseFloat(d) * 1000))
    .filter((n) => Number.isFinite(n));
}

/** A short name for an element in motion findings: `<div.card.grid>`. */
export function tagOf(tagName, className) {
  const classes = typeof className === "string" ? className.trim().split(/\s+/).slice(0, 2) : [];
  return `<${tagName.toLowerCase()}${classes[0] ? `.${classes.join(".")}` : ""}>`;
}

/** The animations that still move under reduced motion: those over `minMs` (10 ms). */
export function motionProblems(seen, minMs = 10) {
  return seen.filter((m) => m.ms > minMs).map((m) => `${m.what} runs ${Math.round(m.ms)}ms`);
}

/**
 * Elements whose box changed size between the first state and a later one. `before` and `after`
 * map a selector to the sizes of its visible matches, each with an optional `name` (its heading).
 */
export function sizeChanges(state, before, after) {
  const problems = [];
  for (const [selector, sizes] of Object.entries(before)) {
    const later = after[selector] ?? [];
    if (later.length !== sizes.length) {
      problems.push(`${selector}: ${sizes.length} visible, ${later.length} after ${state}`);
      continue;
    }
    sizes.forEach((s, i) => {
      const l = later[i];
      if (Math.abs(l.width - s.width) > 0.5 || Math.abs(l.height - s.height) > 0.5) {
        const at = s.name ? ` "${s.name}"` : sizes.length > 1 ? ` #${i + 1}` : "";
        problems.push(
          `${selector}${at}: ${s.width}×${s.height}px, ${l.width}×${l.height}px after ${state}`,
        );
      }
    });
  }
  return problems;
}

/** Every `step` px from 320 to 1440, both ends included. */
export function everyWidths(step, from = 320, to = 1440) {
  if (!(step > 0)) throw new Error(`--every needs a positive number of px, got ${step}`);
  const widths = [];
  for (let w = from; w < to; w += step) widths.push(w);
  widths.push(to);
  return widths;
}
