// @vitest-environment jsdom
import type { HiddenAccount } from "@forkyou/shared";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { HiddenList } from "./hidden-list";

const { api } = vi.hoisted(() => ({ api: vi.fn() }));
vi.mock("@/lib/api.client", () => ({ api }));

beforeEach(() => api.mockReset());
afterEach(cleanup);

const HIDDEN: HiddenAccount[] = [
  {
    username: "rook",
    hiddenAt: "2026-11-28T14:31:00.000Z",
    reason: "No breaks for 20 hours",
    reasonVisible: true,
  },
  { username: "quill", hiddenAt: "2026-11-19T18:47:00.000Z", reason: null, reasonVisible: false },
];

describe("HiddenList", () => {
  it("lists each hidden account with when, why and whether they see it", () => {
    render(<HiddenList accounts={HIDDEN} />);
    const rows = screen.getAllByRole("row").slice(1);

    expect(
      rows.map((r) => [...r.querySelectorAll("td")].slice(0, 4).map((td) => td.textContent)),
    ).toEqual([
      ["rook", "28 Nov 2026", "No breaks for 20 hours", "Yes"],
      ["quill", "19 Nov 2026", "No reason given", "No"],
    ]);
  });

  it("puts an account back and takes it off the list", async () => {
    api.mockResolvedValueOnce(undefined);
    render(<HiddenList accounts={HIDDEN} />);

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Show rook on the board again" }));
    });

    expect(api).toHaveBeenCalledWith("/v1/staff/users/rook/leaderboard-hidden", {
      method: "DELETE",
    });
    expect(screen.queryByText("No breaks for 20 hours")).toBeNull();
    expect(screen.getByRole("status").textContent).toBe("rook is back on the board.");
  });

  it("shows the API's refusal and keeps the account", async () => {
    api.mockRejectedValueOnce(
      new Error("You can't act on your own account or on staff ranked at or above you"),
    );
    render(<HiddenList accounts={HIDDEN} />);

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Show rook on the board again" }));
    });

    expect(screen.getByRole("alert").textContent).toBe(
      "You can't act on your own account or on staff ranked at or above you",
    );
    expect(screen.getByText("No breaks for 20 hours")).toBeDefined();
  });

  it("says when nobody is hidden", () => {
    render(<HiddenList accounts={[]} />);

    expect(screen.getByText("No hidden accounts.")).toBeDefined();
  });
});
