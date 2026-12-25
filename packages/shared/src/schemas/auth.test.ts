import { describe, expect, it } from "vitest";
import { signInReturnSchema } from "./auth.js";

describe("signInReturnSchema", () => {
  const ok = (next: string) => signInReturnSchema.safeParse(next).success;

  it("allows a friend link's page, a profile, the friends board, your profile, Settings and Friends", () => {
    expect(ok(`/f/${"a".repeat(43)}`)).toBe(true);
    expect(ok("/u/ada")).toBe(true);
    expect(ok("/leaderboard?range=week&board=friends")).toBe(true);
    expect(ok("/dashboard")).toBe(true);
    expect(ok("/settings")).toBe(true);
    expect(ok("/friends")).toBe(true);
  });

  it("allows the leaderboard only as the friends board, with a known window", () => {
    expect(ok("/leaderboard")).toBe(false);
    expect(ok("/leaderboard?range=year&board=friends")).toBe(false);
    expect(ok("/leaderboard?range=week&board=friends&x=//example.com")).toBe(false);
  });

  it("refuses anything that could leave the site or reach another page", () => {
    expect(ok("//example.com")).toBe(false);
    expect(ok("https://example.com/u/ada")).toBe(false);
    expect(ok("/\\example.com")).toBe(false);
    expect(ok("/u/ada/../../admin")).toBe(false);
    expect(ok("/u/ada?x=1")).toBe(false);
    expect(ok("/dashboard?x=1")).toBe(false);
    expect(ok("/settings/../admin")).toBe(false);
    expect(ok("/f/short")).toBe(false);
  });
});
