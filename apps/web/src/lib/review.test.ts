import { describe, expect, it } from "vitest";
import { actOn, flagText } from "./review";

describe("flagText", () => {
  it("describes a stretch with no breaks in UTC", () => {
    expect(
      flagText({
        kind: "no_breaks",
        from: "2026-12-01T07:40:00.000Z",
        to: "2026-12-01T21:46:00.000Z",
        seconds: 14 * 3600 + 6 * 60,
      }),
    ).toEqual({ title: "No breaks:", text: "14h 6m straight, Tue 1 Dec, 07:40 to 21:46 UTC" });
  });

  it("describes a sudden jump against the usual week", () => {
    expect(
      flagText({
        kind: "sudden_jump",
        weekSeconds: 61 * 3600 + 20 * 60,
        baselineWeekSeconds: 9.5 * 3600,
      }),
    ).toEqual({ title: "Sudden jump:", text: "61h 20m this week, usually 9h 30m" });
  });
});

describe("actOn", () => {
  const admin = { username: "ada", role: "admin" as const };

  it("lets staff act on people who aren't staff, and on staff below them", () => {
    expect(actOn(admin, { username: "rook", staffRole: null })).toEqual({ allowed: true });
    expect(actOn(admin, { username: "linus", staffRole: "moderator" })).toEqual({ allowed: true });
  });

  it("never lets staff act on themselves", () => {
    expect(actOn(admin, { username: "ada", staffRole: "admin" })).toEqual({
      allowed: false,
      why: "This is your own account. Staff can't act on themselves.",
    });
  });

  it("says a peer is ranked like you", () => {
    expect(actOn(admin, { username: "grace", staffRole: "admin" })).toEqual({
      allowed: false,
      why: "grace is an admin, like you. Staff can only act on accounts ranked below them.",
    });
  });

  it("says when someone is ranked above you", () => {
    expect(
      actOn(
        { username: "linus", role: "moderator" },
        { username: "ada", staffRole: "super_admin" },
      ),
    ).toEqual({
      allowed: false,
      why: "ada is a super admin, ranked above you. Staff can only act on accounts ranked below them.",
    });
  });
});
