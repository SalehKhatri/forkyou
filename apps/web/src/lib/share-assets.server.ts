import "server-only";
import { readFile } from "node:fs/promises";
import { join } from "node:path";

/**
 * The files a share card is drawn with (ADR 0010): the fonts in assets/card-fonts/ (copied by
 * scripts/update-card-fonts.mjs) and the brand and language artwork in public/. Read from disk once
 * per server and kept, so a card doesn't read files on every render. Paths are relative to the web
 * app, which is the working directory in development, `next start` and the Docker image.
 */

type Weight = 400 | 500 | 600 | 700 | 800;
export type CardFont = {
  name: string;
  data: Buffer;
  weight: Weight;
  style: "normal" | "italic";
};

const FONTS: [file: string, name: string, weight: Weight, style: "normal" | "italic"][] = [
  ["geist-400", "Geist", 400, "normal"],
  ["geist-600", "Geist", 600, "normal"],
  ["geist-700", "Geist", 700, "normal"],
  ["geist-mono-500", "Geist Mono", 500, "normal"],
  ["geist-pixel-400", "Geist Pixel", 400, "normal"],
  ["bricolage-grotesque-800", "Bricolage Grotesque", 800, "normal"],
  ["instrument-serif-400-italic", "Instrument Serif", 400, "italic"],
];

const root = process.cwd();
let fonts: Promise<CardFont[]> | undefined;

export function cardFonts(): Promise<CardFont[]> {
  fonts ??= Promise.all(
    FONTS.map(async ([file, name, weight, style]) => ({
      name,
      weight,
      style,
      data: await readFile(join(root, "assets/card-fonts", `${file}.ttf`)),
    })),
  );
  return fonts;
}

const svgs = new Map<string, Promise<string | null>>();

/** A file in public/ (like "brand/ember-party.svg") as a data URL, or null if it's missing. */
export function publicSvg(path: string): Promise<string | null> {
  let svg = svgs.get(path);
  if (!svg) {
    svg = readFile(join(root, "public", path))
      .then((bytes) => `data:image/svg+xml;base64,${bytes.toString("base64")}`)
      .catch(() => null);
    svgs.set(path, svg);
  }
  return svg;
}
