#!/usr/bin/env node
// Copies the fonts the share cards use into apps/web/assets/card-fonts/, with each family's
// licence (SIL Open Font License 1.1, which allows bundling them). The cards are drawn by next/og,
// which needs static TTF files rather than next/font (ADR 0010, docs/brand.md → Share cards).
//
//   node apps/web/scripts/update-card-fonts.mjs
//
// To add a weight, add it to FONTS below and run this. Google Fonts serves static TTF files to
// clients that don't ask for WOFF2, which is what this script does.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

/** Our file name → the family, weight and style on Google Fonts, and its folder in google/fonts. */
const FONTS = {
  "geist-400": { family: "Geist", weight: 400, dir: "geist" },
  "geist-600": { family: "Geist", weight: 600, dir: "geist" },
  "geist-700": { family: "Geist", weight: 700, dir: "geist" },
  "geist-mono-500": { family: "Geist Mono", weight: 500, dir: "geistmono" },
  "geist-pixel-400": { family: "Geist Pixel", weight: 400, dir: "geistpixel" },
  "bricolage-grotesque-800": {
    family: "Bricolage Grotesque",
    weight: 800,
    dir: "bricolagegrotesque",
  },
  "instrument-serif-400-italic": {
    family: "Instrument Serif",
    weight: 400,
    italic: true,
    dir: "instrumentserif",
  },
};

const out = fileURLToPath(new URL("../assets/card-fonts/", import.meta.url));
mkdirSync(out, { recursive: true });

async function fetchOk(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url}: ${res.status}`);
  return res;
}

for (const [name, { family, weight, italic = false }] of Object.entries(FONTS)) {
  const axis = italic ? `ital,wght@1,${weight}` : `wght@${weight}`;
  const css = await (
    await fetchOk(`https://fonts.googleapis.com/css2?family=${family.replaceAll(" ", "+")}:${axis}`)
  ).text();
  const url = css.match(/src: url\((https:[^)]+\.ttf)\)/)?.[1];
  if (!url) throw new Error(`No TTF for ${family} ${weight}`);
  const bytes = Buffer.from(await (await fetchOk(url)).arrayBuffer());
  writeFileSync(join(out, `${name}.ttf`), bytes);
  console.log(`${name}.ttf  ${(bytes.length / 1024).toFixed(0)} KB`);
}

for (const dir of new Set(Object.values(FONTS).map((f) => f.dir))) {
  const licence = await (
    await fetchOk(`https://raw.githubusercontent.com/google/fonts/main/ofl/${dir}/OFL.txt`)
  ).text();
  writeFileSync(join(out, `OFL-${dir}.txt`), licence);
}
console.log(
  `Licences written for ${new Set(Object.values(FONTS).map((f) => f.dir)).size} families.`,
);
