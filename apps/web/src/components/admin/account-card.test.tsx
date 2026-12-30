// @vitest-environment jsdom
import type { StaffUser } from "@forkyou/shared";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AccountCard } from "./account-card";

const { api, refresh } = vi.hoisted(() => ({ api: vi.fn(), refresh: vi.fn() }));
vi.mock("@/lib/api.client", () => ({ api }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));

beforeEach(() => {
  api.mockReset();
  refresh.mockReset();
});
afterEach(cleanup);

const NOW = "2026-12-04T12:00:00.000Z";
const ADMIN = { username: "ada", role: "admin" as const };

function user(overrides: Partial<StaffUser> = {}): StaffUser {
  return {
    username: "rook",
    name: "Rook",
    avatarUrl: null,
    createdAt: "2026-11-02T09:00:00.000Z",
    lastSeenAt: "2026-12-04T10:00:00.000Z",
    staffRole: null,
    leaderboard: { hidden: false, hiddenAt: null, reason: null, reasonVisible: false },
    apiKeys: { active: 2, lastUsedAt: "2026-12-04T11:00:00.000Z" },
    recent: { day: 3600, week: 61 * 3600, month: 90 * 3600 },
    stats: {
      range: "30d",
      totalSeconds: 0,
      days: [{ day: "2026-12-04", seconds: 3600 }],
      languages: [],
      projects: [],
      heatmap: Array.from({ length: 7 }, () => Array<number>(24).fill(0)),
      streak: { current: 0, longest: 0 },
      highlights: { activeDays: 1, dailyAverageSeconds: 3600, bestDay: null },
      editors: [],
      lines: { added: 0, removed: 0 },
    },
    ...overrides,
  };
}

describe("AccountCard", () => {
  it("shows the account's times and keys", () => {
    render(<AccountCard user={user()} me={ADMIN} now={NOW} />);

    expect(screen.getByRole("heading", { name: "rook" })).toBeDefined();
    expect(screen.getByText("Rook · joined 2 Nov 2026 · last seen 2 hours ago")).toBeDefined();
    expect(screen.getByText("61h 0m")).toBeDefined();
    expect(screen.getByText("2 active")).toBeDefined();
    expect(screen.getByText("last used 1 hour ago")).toBeDefined();
    expect(screen.getByText("On the board")).toBeDefined();
  });

  it("shows their row, badges and streak as the API sends them", () => {
    const base = user();
    render(
      <AccountCard
        user={{
          ...base,
          streak: 4,
          badges: [{ badge: "seedling", tier: 1 }],
          row: { style: "plain", title: null, badges: [] },
        }}
        me={ADMIN}
        now={NOW}
      />,
    );

    expect(screen.getByRole("heading", { name: "Row and badges" })).toBeDefined();
    expect(screen.getByText("4-day streak · 1 earned")).toBeDefined();
    expect(screen.getByRole("list", { name: "rook's badges" }).children).toHaveLength(1);
  });

  it("says No streak rather than a 0-day one", () => {
    render(
      <AccountCard
        user={user({ streak: 0, badges: [], row: { style: "plain", title: null, badges: [] } })}
        me={ADMIN}
        now={NOW}
      />,
    );

    expect(screen.getByText("No streak · 0 earned")).toBeDefined();
  });

  it("leaves the row out when an older API doesn't send it", () => {
    render(<AccountCard user={user()} me={ADMIN} now={NOW} />);

    expect(screen.queryByRole("heading", { name: "Row and badges" })).toBeNull();
  });

  it("revokes every key after asking, then refreshes", async () => {
    api.mockResolvedValueOnce({ revoked: 2 });
    render(<AccountCard user={user()} me={ADMIN} now={NOW} />);

    fireEvent.click(screen.getByRole("button", { name: "Revoke all API keys" }));
    expect(api).not.toHaveBeenCalled();
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Revoke all keys" }));
    });

    expect(api).toHaveBeenCalledWith("/v1/staff/users/rook/revoke-keys", { method: "POST" });
    expect(refresh).toHaveBeenCalled();
    expect(screen.getByRole("status").textContent).toBe("rook's API keys were revoked.");
  });

  it("shows the display name, and clears it with a reason after asking", async () => {
    api.mockResolvedValueOnce(undefined);
    render(<AccountCard user={user({ displayName: "Rook R" })} me={ADMIN} now={NOW} />);
    expect(screen.getByText("Rook R", { selector: "bdi" })).toBeDefined();

    fireEvent.click(screen.getByRole("button", { name: "Clear display name" }));
    const clear = screen.getByRole("button", { name: "Clear display name" }) as HTMLButtonElement;
    expect(clear.disabled).toBe(true);
    fireEvent.change(screen.getByRole("textbox", { name: "Reason" }), {
      target: { value: "Pretends to be staff" },
    });
    await act(async () => {
      fireEvent.click(clear);
    });

    expect(api).toHaveBeenCalledWith("/v1/staff/users/rook/display-name", {
      method: "DELETE",
      body: JSON.stringify({ reason: "Pretends to be staff" }),
    });
    expect(refresh).toHaveBeenCalled();
    expect(screen.getByRole("status").textContent).toBe("rook's display name was cleared.");
  });

  it("offers no clearing when there's no display name", () => {
    render(<AccountCard user={user()} me={ADMIN} now={NOW} />);

    expect(screen.queryByRole("button", { name: "Clear display name" })).toBeNull();
  });

  it("tells moderators that revoking keys needs an admin", () => {
    render(<AccountCard user={user()} me={{ username: "linus", role: "moderator" }} now={NOW} />);

    expect(screen.queryByRole("button", { name: "Revoke all API keys" })).toBeNull();
    expect(screen.getByText("Revoking keys needs an admin.")).toBeDefined();
    expect(screen.getByRole("button", { name: "Hide from board" })).toBeDefined();
  });

  it("shows a hidden account's reason and puts it back on the board", async () => {
    api.mockResolvedValueOnce(undefined);
    const hidden = user({
      leaderboard: {
        hidden: true,
        hiddenAt: NOW,
        reason: "No breaks for 14 hours",
        reasonVisible: true,
      },
    });
    render(<AccountCard user={hidden} me={ADMIN} now={NOW} />);

    expect(screen.getByText("Hidden from the board")).toBeDefined();
    expect(screen.getByText("No breaks for 14 hours")).toBeDefined();
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Show on the board again" }));
    });

    expect(api).toHaveBeenCalledWith("/v1/staff/users/rook/leaderboard-hidden", {
      method: "DELETE",
    });
    expect(screen.getByRole("status").textContent).toBe("rook is back on the board.");
  });

  it("says plainly why you can't act on a peer, with no actions", () => {
    render(
      <AccountCard user={user({ username: "grace", staffRole: "admin" })} me={ADMIN} now={NOW} />,
    );

    expect(screen.getByRole("note").textContent).toBe(
      "grace is an admin, like you. Staff can only act on accounts ranked below them.",
    );
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("shows the API's refusal", async () => {
    api.mockRejectedValueOnce(new Error("Revoking keys needs an admin."));
    render(<AccountCard user={user()} me={ADMIN} now={NOW} />);

    fireEvent.click(screen.getByRole("button", { name: "Revoke all API keys" }));
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Revoke all keys" }));
    });

    expect(screen.getByRole("alert").textContent).toBe("Revoking keys needs an admin.");
    expect(refresh).not.toHaveBeenCalled();
  });
});
