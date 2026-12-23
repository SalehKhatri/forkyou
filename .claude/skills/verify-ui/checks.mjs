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

export function durationsMs(value) {
  return value
    .split(",")
    .map((d) => d.trim())
    .map((d) => (d.endsWith("ms") ? Number.parseFloat(d) : Number.parseFloat(d) * 1000))
    .filter((n) => Number.isFinite(n));
}

export function elementLabel(tagName, className) {
  const classes = typeof className === "string" ? className.trim().split(/\s+/).slice(0, 2) : [];
  return `<${tagName.toLowerCase()}${classes[0] ? `.${classes.join(".")}` : ""}>`;
}

/** `seen` is measured under reduced motion. */
export function motionProblems(seen, minMs = 10) {
  return seen.filter((m) => m.ms > minMs).map((m) => `${m.what} runs ${Math.round(m.ms)}ms`);
}

const MAY_ANIMATE = ["transform", "translate", "scale", "rotate", "opacity", "clip-path", "color"];
const DRAWN_IN_COLOUR = ["fill", "stroke"];

/**
 * brand.md → Motion: transform, opacity, colour and clip-path, plus switches that move nothing
 * (`display`, `overlay` for a dialog's exit). Takes CSS or keyframe (camelCase) names.
 */
export function allowedToAnimate(property) {
  const p = property.startsWith("--")
    ? property
    : property.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
  if (p.startsWith("--")) return /color|gradient/.test(p);
  return (
    MAY_ANIMATE.includes(p) ||
    DRAWN_IN_COLOUR.includes(p) ||
    p.endsWith("-color") ||
    ["display", "overlay", "visibility", "content-visibility", "pointer-events"].includes(p)
  );
}

/**
 * `seen`: what animated after a click, each `{ what, properties, ms, infinite }`, `ms` being its
 * delay plus every run. A loop that never ends is ambient motion, which brand.md allows.
 */
export function clickMotionProblems(seen, maxMs = 1000) {
  const problems = [];
  for (const m of seen) {
    // Chrome's own view-transition animations, not the page's. A page's script animation on a
    // `::view-transition-…` pseudo-element is its own and counts.
    if (m.what.startsWith("-ua-")) continue;
    const refused = m.properties.filter((p) => !allowedToAnimate(p));
    if (refused.length)
      problems.push(
        `${m.what} animates ${refused.join(", ")} (brand.md → Motion: transform, opacity, colour and clip-path only)`,
      );
    if (!m.infinite && m.ms > maxMs)
      problems.push(`${m.what} runs ${Math.round(m.ms)}ms (over ${maxMs}ms)`);
  }
  return [...new Set(problems)];
}

/**
 * Cumulative Layout Shift as Web Vitals counts it: the worst window of shifts each less than a
 * second after the last, at most five seconds long. Shifts right after input don't count.
 */
export function cumulativeLayoutShift(shifts) {
  let worst = 0;
  let current = 0;
  let start = Number.NEGATIVE_INFINITY;
  let last = Number.NEGATIVE_INFINITY;
  for (const s of shifts) {
    if (s.hadRecentInput) continue;
    if (s.startTime - last < 1000 && s.startTime - start < 5000) current += s.value;
    else {
      current = s.value;
      start = s.startTime;
    }
    last = s.startTime;
    worst = Math.max(worst, current);
  }
  return worst;
}

/**
 * `before` and `after` map a selector to the sizes of its visible matches, each with an optional
 * `name` (its heading).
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

export function widthsEvery(step, from = 320, to = 1440) {
  if (!(step > 0)) throw new Error(`--every needs a positive number of px, got ${step}`);
  const widths = [];
  for (let w = from; w < to; w += step) widths.push(w);
  widths.push(to);
  return widths;
}
