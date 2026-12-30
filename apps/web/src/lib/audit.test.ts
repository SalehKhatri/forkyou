import type { AuditEntry } from "@forkyou/shared";
import { describe, expect, it } from "vitest";
import { auditTime, describeAudit } from "./audit";

function entry(
  action: string,
  details: Record<string, unknown> = {},
  overrides: Partial<AuditEntry> = {},
): AuditEntry {
  return {
    id: "00000000-0000-4000-8000-000000000001",
    action,
    actor: "ada",
    target: "rook",
    details,
    createdAt: "2026-12-04T12:00:00.000Z",
    ...overrides,
  };
}

describe("describeAudit", () => {
  it("says what a hide was for, and whether they see the reason", () => {
    expect(
      describeAudit(
        entry("leaderboard.hide", { reason: "No breaks for 14 hours", showReason: true }),
      ),
    ).toEqual({
      actor: "ada",
      verb: "hid",
      target: "rook",
      after: "from the board",
      detail: "Reason, shown to them: “No breaks for 14 hours”",
    });
    expect(
      describeAudit(entry("leaderboard.hide", { reason: "x", showReason: false })).detail,
    ).toBe("Reason, not shown to them: “x”");
  });

  it("says whose display name was cleared and why, never the name", () => {
    expect(describeAudit(entry("display_name.reset", { reason: "Impersonation" }))).toEqual({
      actor: "ada",
      verb: "cleared the display name of",
      target: "rook",
      after: "",
      detail: "Reason: “Impersonation”",
    });
  });

  it("describes putting someone back, with the old reason", () => {
    expect(describeAudit(entry("leaderboard.show", { previousReason: "Odd week" }))).toMatchObject({
      verb: "put",
      after: "back on the board",
      detail: "The reason was: “Odd week”",
    });
  });

  it("quotes a dismissal's note, and leaves it out when there isn't one", () => {
    expect(describeAudit(entry("review.dismiss", { note: "Hackathon weekend" })).detail).toBe(
      "“Hackathon weekend”",
    );
    expect(describeAudit(entry("review.dismiss")).detail).toBeNull();
  });

  it("counts revoked keys", () => {
    expect(describeAudit(entry("keys.revoke", { count: 3 })).verb).toBe("revoked 3 API keys of");
    expect(describeAudit(entry("keys.revoke", { count: 1 })).verb).toBe("revoked 1 API key of");
  });

  it("tells an appointment from a role change and a removal", () => {
    expect(
      describeAudit(entry("staff.appoint", { role: "moderator", previousRole: null })),
    ).toMatchObject({
      verb: "appointed",
      after: "as a moderator",
      detail: null,
    });
    expect(
      describeAudit(entry("staff.appoint", { role: "admin", previousRole: "moderator" })),
    ).toMatchObject({
      verb: "made",
      after: "an admin",
      detail: "Was a moderator.",
    });
    expect(describeAudit(entry("staff.remove", { previousRole: "admin" }))).toMatchObject({
      verb: "removed",
      after: "from staff",
      detail: "Was an admin.",
    });
  });

  it("names deleted accounts, and shows unknown actions by name", () => {
    expect(
      describeAudit(entry("leaderboard.show", {}, { actor: null, target: null })),
    ).toMatchObject({
      actor: "a deleted account",
      target: "a deleted account",
    });
    expect(describeAudit(entry("future.thing")).verb).toBe("future.thing");
  });
});

describe("auditTime", () => {
  const now = new Date("2026-12-04T12:00:00.000Z");

  it("says today and yesterday, then the date, in UTC", () => {
    expect(auditTime("2026-12-04T06:02:00.000Z", now)).toBe("Today 06:02");
    expect(auditTime("2026-12-03T22:10:00.000Z", now)).toBe("Yesterday 22:10");
    expect(auditTime("2026-11-28T14:31:00.000Z", now)).toBe("28 Nov 14:31");
  });

  it("adds the year when it isn't this one", () => {
    expect(auditTime("2025-12-30T09:00:00.000Z", now)).toBe("30 Dec 2025 09:00");
  });
});
