// @vitest-environment jsdom
import type { StaffUserListItem } from "@forkyou/shared";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AccountSearch } from "./account-search";
import { SEARCH_DEBOUNCE_MS } from "./use-account-search";

const { api, push } = vi.hoisted(() => ({ api: vi.fn(), push: vi.fn() }));
vi.mock("@/lib/api.client", () => ({ api }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));

const NOW = "2026-12-04T12:00:00.000Z";

function item(username: string, overrides: Partial<StaffUserListItem> = {}): StaffUserListItem {
  return {
    username,
    avatarUrl: null,
    staffRole: null,
    hidden: false,
    lastSeenAt: "2026-12-04T11:55:00.000Z",
    ...overrides,
  };
}

const RECENT = [item("ada", { staffRole: "admin" }), item("linus", { lastSeenAt: null })];

beforeEach(() => {
  vi.useFakeTimers();
  api.mockReset();
  push.mockReset();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const box = () => screen.getByRole("searchbox", { name: "Find an account" });

async function type(text: string) {
  fireEvent.change(box(), { target: { value: text } });
  await act(async () => {
    vi.advanceTimersByTime(SEARCH_DEBOUNCE_MS);
  });
}

describe("AccountSearch", () => {
  it("starts with the recently seen accounts, each one a link", () => {
    render(<AccountSearch recent={RECENT} openUsername={null} now={NOW} />);

    const ada = screen.getByRole("link", { name: /ada/ });
    expect(ada.getAttribute("href")).toBe("/admin?tab=accounts&user=ada");
    expect(ada.textContent).toContain("Admin");
    expect(ada.textContent).toContain("seen 5 minutes ago");
    expect(screen.getByRole("link", { name: /linus/ }).textContent).toContain("never seen");
  });

  it("searches once you stop typing, not on every key", async () => {
    api.mockResolvedValue([item("Rook", { hidden: true })]);
    render(<AccountSearch recent={RECENT} openUsername={null} now={NOW} />);

    fireEvent.change(box(), { target: { value: "r" } });
    fireEvent.change(box(), { target: { value: "ro" } });
    expect(api).not.toHaveBeenCalled();
    await type("ROO");

    expect(api).toHaveBeenCalledTimes(1);
    expect(api).toHaveBeenCalledWith("/v1/staff/users?q=ROO");
    const rook = screen.getByRole("link", { name: /Rook/ });
    expect(rook.textContent).toContain("Hidden");
    expect(screen.queryByRole("link", { name: /ada/ })).toBeNull();
  });

  it("opens the first match on Enter", async () => {
    api.mockResolvedValue([item("Rook"), item("brooke")]);
    render(<AccountSearch recent={RECENT} openUsername={null} now={NOW} />);

    await type("roo");
    fireEvent.submit(box());

    expect(push).toHaveBeenCalledWith("/admin?tab=accounts&user=Rook");
  });

  it("says when nothing matches", async () => {
    api.mockResolvedValue([]);
    render(<AccountSearch recent={RECENT} openUsername={null} now={NOW} />);

    await type("zzz");

    expect(screen.getByText(/No account matches/).textContent).toBe("No account matches zzz.");
  });

  it("goes back to the recent accounts when the box is cleared", async () => {
    api.mockResolvedValue([item("Rook")]);
    render(<AccountSearch recent={RECENT} openUsername={null} now={NOW} />);

    await type("roo");
    await type("");

    expect(screen.getByRole("link", { name: /ada/ })).toBeDefined();
    expect(screen.queryByRole("link", { name: /Rook/ })).toBeNull();
  });

  it("marks the open account, whatever case it was typed in", () => {
    render(<AccountSearch recent={RECENT} openUsername="ADA" now={NOW} />);

    expect(screen.getByRole("link", { name: /ada/ }).getAttribute("aria-current")).toBe("true");
    expect(screen.getByRole("link", { name: /linus/ }).getAttribute("aria-current")).toBeNull();
  });

  it("shows the API's error", async () => {
    api.mockRejectedValue(new Error("Your session has expired. Sign in again."));
    render(<AccountSearch recent={RECENT} openUsername={null} now={NOW} />);

    await type("roo");

    expect(screen.getByRole("alert").textContent).toBe("Your session has expired. Sign in again.");
  });
});
