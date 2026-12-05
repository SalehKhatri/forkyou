// @vitest-environment jsdom
import type { AuditEntry } from "@forkyou/shared";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AuditLog } from "./audit-log";

const { api } = vi.hoisted(() => ({ api: vi.fn() }));
vi.mock("@/lib/api.client", () => ({ api }));

beforeEach(() => api.mockReset());
afterEach(cleanup);

const NOW = "2026-12-04T12:00:00.000Z";

function entry(
  id: number,
  action: string,
  details: Record<string, unknown>,
  createdAt: string,
): AuditEntry {
  return {
    id: `00000000-0000-4000-8000-00000000000${id}`,
    action,
    actor: "ada",
    target: "rook",
    details,
    createdAt,
  };
}

const FIRST = {
  entries: [
    entry(1, "review.dismiss", { note: "Hackathon weekend" }, "2026-12-04T06:02:00.000Z"),
    entry(2, "keys.revoke", { count: 3 }, "2026-12-03T22:10:00.000Z"),
  ],
  next: "cursor-1",
};

describe("AuditLog", () => {
  it("says what each staff member did, newest first", () => {
    render(<AuditLog first={FIRST} now={NOW} />);
    const items = within(screen.getByRole("list", { name: "Audit log" })).getAllByRole("listitem");

    expect(items.map((li) => li.textContent)).toEqual([
      "Today 06:02ada dismissed the review of rook“Hackathon weekend”",
      "Yesterday 22:10ada revoked 3 API keys of rook",
    ]);
  });

  it("loads older entries with the cursor, until there are no more", async () => {
    api.mockResolvedValueOnce({
      entries: [
        entry(3, "staff.remove", { previousRole: "moderator" }, "2026-11-12T11:03:00.000Z"),
      ],
      next: null,
    });
    render(<AuditLog first={FIRST} now={NOW} />);

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Older entries" }));
    });

    expect(api).toHaveBeenCalledWith("/v1/staff/audit?limit=50&before=cursor-1");
    expect(screen.getByText("Was a moderator.")).toBeDefined();
    expect(screen.queryByRole("button", { name: "Older entries" })).toBeNull();
  });

  it("says so before anything has happened", () => {
    render(<AuditLog first={{ entries: [], next: null }} now={NOW} />);

    expect(
      screen.getByText("Nothing yet. Staff actions appear here as they happen."),
    ).toBeDefined();
  });
});
