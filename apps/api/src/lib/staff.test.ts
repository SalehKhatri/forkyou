import { describe, expect, it } from "vitest";
import { loadEnv } from "../env.js";
import { staffRoleOf } from "./staff.js";

const env = loadEnv({
  NODE_ENV: "test",
  DATABASE_URL: "postgres://unused/test",
  SUPER_ADMIN_GITHUB_IDS: "7, 42",
});

describe("SUPER_ADMIN_GITHUB_IDS", () => {
  it("parses comma-separated GitHub ids, tolerating spaces", () => {
    expect(env.SUPER_ADMIN_GITHUB_IDS).toEqual([7, 42]);
  });

  it("is empty by default, so nobody is a super admin", () => {
    const plain = loadEnv({ NODE_ENV: "test", DATABASE_URL: "postgres://unused/test" });

    expect(plain.SUPER_ADMIN_GITHUB_IDS).toEqual([]);
  });

  it("refuses usernames, so a renamed or recycled GitHub login can't become super admin", () => {
    expect(() =>
      loadEnv({ DATABASE_URL: "postgres://unused/test", SUPER_ADMIN_GITHUB_IDS: "octocat" }),
    ).toThrow("Expected comma-separated GitHub ids");
  });
});

describe("staffRoleOf", () => {
  it("makes configured GitHub ids super admins, whatever is stored", () => {
    expect(staffRoleOf({ githubId: 42, staffRole: null }, env)).toBe("super_admin");
    expect(staffRoleOf({ githubId: 42, staffRole: "moderator" }, env)).toBe("super_admin");
  });

  it("uses the stored role for everyone else", () => {
    expect(staffRoleOf({ githubId: 5, staffRole: "admin" }, env)).toBe("admin");
    expect(staffRoleOf({ githubId: 5, staffRole: null }, env)).toBeNull();
  });
});
