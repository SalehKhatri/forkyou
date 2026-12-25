// @vitest-environment jsdom
import type { StaffMember } from "@forkyou/shared";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { StaffMembers } from "./staff-members";
import { SEARCH_DEBOUNCE_MS } from "./use-account-search";

const { api } = vi.hoisted(() => ({ api: vi.fn() }));
vi.mock("@/lib/api.client", () => ({ api }));

beforeEach(() => {
  vi.useFakeTimers();
  api.mockReset();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const NOW = "2026-12-04T12:00:00.000Z";
const MEMBERS: StaffMember[] = [
  { username: "grace", avatarUrl: null, role: "super_admin" },
  { username: "ada", avatarUrl: null, role: "admin" },
  { username: "linus", avatarUrl: null, role: "moderator" },
];

const row = (name: string) =>
  within(screen.getByRole("list", { name: "Staff members" }))
    .getAllByRole("listitem")
    .find((li) => li.textContent?.includes(name)) as HTMLElement;

/** Opens the role menu named `name` and picks `role`. */
function pickRole(name: RegExp, role: string) {
  fireEvent.keyDown(screen.getByRole("button", { name }), { key: "Enter" });
  fireEvent.click(screen.getByRole("menuitemradio", { name: role }));
}

async function search(text: string) {
  fireEvent.change(screen.getByLabelText("Find the account to appoint"), {
    target: { value: text },
  });
  await act(async () => {
    vi.advanceTimersByTime(SEARCH_DEBOUNCE_MS);
  });
}

describe("StaffMembers, read only", () => {
  it("shows admins and moderators the list with roles, and nothing to change", () => {
    render(<StaffMembers members={MEMBERS.slice(1)} canManage={false} now={NOW} />);

    expect(within(row("ada")).getByText("Admin")).toBeDefined();
    expect(within(row("linus")).getByText("Moderator")).toBeDefined();
    expect(screen.queryByRole("combobox")).toBeNull();
    expect(screen.queryByRole("button")).toBeNull();
    expect(screen.queryByRole("heading", { name: "Appoint someone" })).toBeNull();
    expect(
      screen.getByText(
        "The staff ranked at or below you. Only super admins appoint, change or remove staff.",
      ),
    ).toBeDefined();
  });
});

describe("StaffMembers, for super admins", () => {
  it("shows super admins as fixed, and a role choice for everyone else", () => {
    render(<StaffMembers members={MEMBERS} canManage now={NOW} />);

    expect(within(row("grace")).getByText("from server config")).toBeDefined();
    expect(within(row("grace")).queryByRole("button", { name: /^Role for/ })).toBeNull();
    expect(within(row("ada")).getByRole("button", { name: "Role for ada Admin" })).toBeDefined();
  });

  it("changes a role at once", async () => {
    api.mockResolvedValueOnce({ username: "linus", avatarUrl: null, role: "admin" });
    render(<StaffMembers members={MEMBERS} canManage now={NOW} />);

    fireEvent.keyDown(screen.getByRole("button", { name: /^Role for linus/ }), { key: "Enter" });
    await act(async () => {
      fireEvent.click(screen.getByRole("menuitemradio", { name: "Admin" }));
    });

    expect(api).toHaveBeenCalledWith("/v1/staff/members/linus", {
      method: "PUT",
      body: JSON.stringify({ role: "admin" }),
    });
    expect(screen.getByRole("status").textContent).toBe("linus is now an admin.");
  });

  it("asks before removing someone, then removes them", async () => {
    api.mockResolvedValueOnce(undefined);
    render(<StaffMembers members={MEMBERS} canManage now={NOW} />);

    fireEvent.click(screen.getByRole("button", { name: "Remove linus from staff" }));
    expect(api).not.toHaveBeenCalled();
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Remove" }));
    });

    expect(api).toHaveBeenCalledWith("/v1/staff/members/linus", { method: "DELETE" });
    expect(screen.getByRole("status").textContent).toBe("linus was removed from staff.");
  });
});

describe("Appointing someone", () => {
  it("finds the account, shows it to check, then appoints it", async () => {
    api.mockResolvedValueOnce([
      {
        username: "Rook",
        avatarUrl: null,
        staffRole: null,
        hidden: true,
        lastSeenAt: "2026-12-04T11:55:00.000Z",
      },
    ]);
    render(<StaffMembers members={MEMBERS} canManage now={NOW} />);

    await search("roo");
    expect(api).toHaveBeenCalledWith("/v1/staff/users?q=roo");
    fireEvent.click(
      within(screen.getByRole("list", { name: "Matching accounts" })).getByRole("button", {
        name: /Rook/,
      }),
    );

    expect(screen.getByText("seen 5 minutes ago")).toBeDefined();
    expect(screen.getByText("Not staff")).toBeDefined();
    expect(screen.getByText("Hidden")).toBeDefined();

    api.mockResolvedValueOnce({ username: "Rook", avatarUrl: null, role: "admin" });
    pickRole(/^Role (Moderator|Admin)$/, "Admin");
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Appoint Rook" }));
    });

    expect(api).toHaveBeenLastCalledWith("/v1/staff/members/Rook", {
      method: "PUT",
      body: JSON.stringify({ role: "admin" }),
    });
    expect(row("Rook")).toBeDefined();
    expect(screen.getByRole("status").textContent).toBe("Rook was appointed as an admin.");
  });

  it("lets you change your mind before saving anything", async () => {
    api.mockResolvedValueOnce([
      { username: "Rook", avatarUrl: null, staffRole: null, hidden: false, lastSeenAt: null },
    ]);
    render(<StaffMembers members={MEMBERS} canManage now={NOW} />);

    await search("roo");
    fireEvent.click(
      within(screen.getByRole("list", { name: "Matching accounts" })).getByRole("button", {
        name: /Rook/,
      }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Change" }));

    expect(screen.getByLabelText("Find the account to appoint")).toBeDefined();
    expect(api).toHaveBeenCalledTimes(1);
  });

  it("says when someone already has that role, and won't appoint them again", async () => {
    api.mockResolvedValueOnce([
      {
        username: "linus",
        avatarUrl: null,
        staffRole: "moderator",
        hidden: false,
        lastSeenAt: null,
      },
    ]);
    render(<StaffMembers members={MEMBERS} canManage now={NOW} />);

    await search("lin");
    fireEvent.click(
      within(screen.getByRole("list", { name: "Matching accounts" })).getByRole("button", {
        name: /linus/,
      }),
    );

    expect(screen.getByText("linus is already a moderator.")).toBeDefined();
    expect(
      (screen.getByRole("button", { name: "Appoint linus" }) as HTMLButtonElement).disabled,
    ).toBe(true);
  });

  it("says when no account matches", async () => {
    api.mockResolvedValueOnce([]);
    render(<StaffMembers members={MEMBERS} canManage now={NOW} />);

    await search("nobody");

    expect(
      screen.getByText("No account matches. They need to have signed in to ForkYou once."),
    ).toBeDefined();
  });
});
