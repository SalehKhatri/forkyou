import { describe, expect, it } from "vitest";
import { meResponseSchema, settingsUpdateSchema } from "./me.js";
import { displayNameSchema, HEARD_FROM, welcomeSchema } from "./welcome.js";

const ok = (name: string) => displayNameSchema.safeParse(name);

describe("displayNameSchema (ADR 0032)", () => {
  it("keeps plain names, trimmed, with runs of spaces made one", () => {
    expect(ok("  Ada   Lovelace ").data).toBe("Ada Lovelace");
    expect(ok("José Núñez-O'Brien").data).toBe("José Núñez-O'Brien");
    expect(ok("李小龍").data).toBe("李小龍");
    expect(ok("Linus T.").data).toBe("Linus T.");
  });

  it("takes 1 to 40 characters, counting characters rather than bytes", () => {
    expect(ok("a".repeat(40)).success).toBe(true);
    expect(ok("a".repeat(41)).success).toBe(false);
    expect(ok("é".repeat(40)).success).toBe(true);
    expect(ok("   ").success).toBe(false);
    expect(ok("").success).toBe(false);
  });

  it("refuses line breaks, control and invisible formatting characters", () => {
    expect(ok("Ada\u202Eecalevol").success).toBe(false); // right-to-left override
    expect(ok("Ada\u200BLovelace").success).toBe(false); // zero-width space
    expect(ok("Ada\u0000").success).toBe(false);
    // A line break inside is a run of space like any other, so it's made one space.
    expect(ok("Ada\nLovelace").data).toBe("Ada Lovelace");
  });

  it("refuses names that draw nothing, hide characters or stack marks", () => {
    expect(ok("\u3164\u3164").success).toBe(false); // Hangul filler
    expect(ok("Ada\uFE0F").success).toBe(false); // variation selector
    expect(ok("A\u034Fda").success).toBe(false); // combining grapheme joiner
    expect(ok("\u0301Ada").success).toBe(false); // a mark with nothing to sit on
    expect(ok(`Z${"\u0301".repeat(36)}`).success).toBe(false);
    expect(ok("Zoë").success).toBe(true);
    expect(ok("Nguyễn").success).toBe(true);
    expect(ok("שָּׁלוֹם").success).toBe(true); // Hebrew with full vowel marks
  });

  it("refuses anything that reads as a link, and symbols such as emoji", () => {
    expect(ok("ada.dev://x").success).toBe(false);
    expect(ok("https://example.com").success).toBe(false);
    expect(ok("WWW.example.com").success).toBe(false);
    expect(ok("ａｄａ：／／ｘ").success).toBe(false); // fullwidth
    expect(ok("ｗｗｗ．ｘ").success).toBe(false);
    expect(ok("Ada 🔥").success).toBe(false);
    expect(ok("<script>").success).toBe(false);
  });
});

describe("the welcome contract", () => {
  it("takes where you heard about ForkYou from the presets only, or nothing", () => {
    expect(welcomeSchema.parse({})).toEqual({});
    expect(welcomeSchema.parse({ heardFrom: "github" })).toEqual({ heardFrom: "github" });
    expect(welcomeSchema.safeParse({ heardFrom: "my friend bob" }).success).toBe(false);
    expect(HEARD_FROM).toContain("other");
  });

  it("lets settings set or clear a display name", () => {
    expect(settingsUpdateSchema.parse({ displayName: " Ada " })).toEqual({ displayName: "Ada" });
    expect(settingsUpdateSchema.parse({ displayName: null })).toEqual({ displayName: null });
  });

  it("reads an older server's /v1/me as no display name and already welcomed", () => {
    const me = meResponseSchema.parse({
      id: "8f9a3c1e-2b4d-4e6f-8a1b-3c5d7e9f0a2b",
      username: "ada",
      name: null,
      avatarUrl: null,
      showPresence: true,
      showLanguage: true,
      createdAt: "2026-11-16T10:00:00.000Z",
    });
    expect([me.displayName, me.welcomed]).toEqual([null, true]);
  });
});
