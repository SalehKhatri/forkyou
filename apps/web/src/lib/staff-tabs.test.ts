import { describe, expect, it } from "vitest";
import { pickTab, ROLE_LABEL, tabsFor } from "./staff-tabs";

describe("tabsFor", () => {
  it("gives moderators the review tabs and staff, admins the audit log too", () => {
    const review = ["overview", "review", "accounts", "hidden"];
    expect(tabsFor("moderator").map((t) => t.id)).toEqual([...review, "staff"]);
    expect(tabsFor("admin").map((t) => t.id)).toEqual([...review, "audit", "staff"]);
    expect(tabsFor("super_admin").map((t) => t.id)).toEqual([...review, "audit", "staff"]);
  });

  it("gives someone who isn't staff nothing", () => {
    expect(tabsFor(null)).toEqual([]);
  });
});

describe("pickTab", () => {
  it("opens the tab asked for", () => {
    expect(pickTab("admin", "accounts")?.id).toBe("accounts");
  });

  it("falls back to the first tab for a missing or unknown one", () => {
    expect(pickTab("moderator", undefined)?.id).toBe("overview");
    expect(pickTab("moderator", "nope")?.id).toBe("overview");
  });

  it("never opens a tab your role can't read, and opens the ones it can", () => {
    expect(pickTab("moderator", "audit")?.id).toBe("overview");
    expect(pickTab("admin", "staff")?.id).toBe("staff");
  });

  it("has no tab for someone who isn't staff", () => {
    expect(pickTab(null, "overview")).toBeNull();
  });
});

describe("ROLE_LABEL", () => {
  it("names each role in plain words", () => {
    expect(ROLE_LABEL).toEqual({
      moderator: "Moderator",
      admin: "Admin",
      super_admin: "Super admin",
    });
  });
});
