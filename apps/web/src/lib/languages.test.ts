import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { languageLogo, languageName, logoFiles, topLanguages } from "./languages";

describe("languageName", () => {
  it("maps known ids to their display names", () => {
    expect(languageName("typescriptreact")).toBe("TSX");
    expect(languageName("cpp")).toBe("C++");
    expect(languageName("zig")).toBe("Zig");
  });

  it("passes ids it doesn't know through as they are", () => {
    expect(languageName("abap")).toBe("abap");
  });

  it("shows a dash when there's no language", () => {
    expect(languageName(null)).toBe("—");
    expect(languageName(undefined)).toBe("—");
  });
});

describe("languageLogo", () => {
  it("points at the logo in public/languages", () => {
    expect(languageLogo("typescript")).toEqual({ src: "/languages/typescript.svg", dark: false });
  });

  it("uses one logo for related ids", () => {
    expect(languageLogo("typescriptreact")?.src).toBe("/languages/react.svg");
    expect(languageLogo("javascriptreact")?.src).toBe("/languages/react.svg");
  });

  it("marks mostly black logos, which are inverted on dark panels", () => {
    expect(languageLogo("rust")).toEqual({ src: "/languages/rust.svg", dark: true });
    expect(languageLogo("markdown")?.dark).toBe(true);
  });

  it("has no logo for unknown ids, a missing language, or SQL", () => {
    expect(languageLogo("abap")).toBeNull();
    expect(languageLogo(null)).toBeNull();
    expect(languageLogo("sql")).toBeNull();
  });
});

describe("logo files", () => {
  // Every logo the table names must have been copied by scripts/update-language-logos.mjs.
  it.each(logoFiles())("public/languages/%s.svg exists", (logo) => {
    const path = fileURLToPath(new URL(`../../public/languages/${logo}.svg`, import.meta.url));
    expect(existsSync(path)).toBe(true);
  });
});

describe("topLanguages", () => {
  it("shows the first four and counts the rest", () => {
    expect(topLanguages(["a", "b", "c", "d", "e", "f", "g"])).toEqual({
      shown: ["a", "b", "c", "d"],
      more: 3,
    });
  });

  it("has nothing more when there are four or fewer", () => {
    expect(topLanguages(["a", "b"])).toEqual({ shown: ["a", "b"], more: 0 });
    expect(topLanguages([])).toEqual({ shown: [], more: 0 });
  });

  it("takes a different limit", () => {
    expect(topLanguages(["a", "b", "c"], 2)).toEqual({ shown: ["a", "b"], more: 1 });
  });
});
