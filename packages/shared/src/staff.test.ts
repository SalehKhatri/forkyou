import { describe, expect, it } from "vitest";
import { can, outranks, seesStaff } from "./staff.js";

describe("can", () => {
  it("gives moderators review and leaderboard moderation only", () => {
    expect(can("moderator", "review")).toBe(true);
    expect(can("moderator", "moderate")).toBe(true);
    expect(can("moderator", "revokeKeys")).toBe(false);
    expect(can("moderator", "readAudit")).toBe(false);
    expect(can("moderator", "manageStaff")).toBe(false);
  });

  it("adds key revocation and the audit log for admins, but not managing staff", () => {
    expect(can("admin", "revokeKeys")).toBe(true);
    expect(can("admin", "readAudit")).toBe(true);
    expect(can("admin", "manageStaff")).toBe(false);
  });

  it("gives super admins everything", () => {
    expect(can("super_admin", "manageStaff")).toBe(true);
    expect(can("super_admin", "review")).toBe(true);
  });

  it("gives non-staff nothing", () => {
    expect(can(null, "review")).toBe(false);
  });
});

describe("outranks", () => {
  it("lets staff act only on lower ranks", () => {
    expect(outranks("moderator", null)).toBe(true);
    expect(outranks("admin", "moderator")).toBe(true);
    expect(outranks("super_admin", "admin")).toBe(true);
  });

  it("never lets staff act on their own rank or above", () => {
    expect(outranks("moderator", "moderator")).toBe(false);
    expect(outranks("moderator", "admin")).toBe(false);
    expect(outranks("admin", "super_admin")).toBe(false);
    expect(outranks("super_admin", "super_admin")).toBe(false);
  });

  it("gives non-staff no rank over anyone", () => {
    expect(outranks(null, null)).toBe(false);
  });
});

describe("seesStaff", () => {
  it("shows each role the staff ranked at or below it", () => {
    expect(seesStaff("super_admin", "super_admin")).toBe(true);
    expect(seesStaff("admin", "admin")).toBe(true);
    expect(seesStaff("admin", "moderator")).toBe(true);
    expect(seesStaff("moderator", "moderator")).toBe(true);
  });

  it("never shows staff ranked above you, or anything to non-staff", () => {
    expect(seesStaff("admin", "super_admin")).toBe(false);
    expect(seesStaff("moderator", "admin")).toBe(false);
    expect(seesStaff(null, "moderator")).toBe(false);
  });

  it("lets every staff role see the list, but only super admins manage it", () => {
    expect(can("moderator", "viewStaff")).toBe(true);
    expect(can("admin", "manageStaff")).toBe(false);
  });
});
