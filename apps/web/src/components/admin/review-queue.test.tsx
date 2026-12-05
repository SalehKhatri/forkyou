// @vitest-environment jsdom
import type { ReviewQueueEntry } from "@forkyou/shared";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ReviewQueue } from "./review-queue";

const { api } = vi.hoisted(() => ({ api: vi.fn() }));
vi.mock("@/lib/api.client", () => ({ api }));

beforeEach(() => {
  api.mockReset();
  window.matchMedia = vi
    .fn()
    .mockReturnValue({ matches: true }) as unknown as typeof window.matchMedia;
});
afterEach(cleanup);

const QUEUE: ReviewQueueEntry[] = [
  {
    username: "rook",
    avatarUrl: null,
    weekSeconds: 61 * 3600 + 20 * 60,
    flags: [
      {
        kind: "no_breaks",
        from: "2026-12-01T07:40:00.000Z",
        to: "2026-12-01T21:46:00.000Z",
        seconds: 50760,
      },
      { kind: "sudden_jump", weekSeconds: 220800, baselineWeekSeconds: 34200 },
    ],
  },
  { username: "quill", avatarUrl: null, weekSeconds: 3600, flags: [] },
];

describe("ReviewQueue", () => {
  it("lists each account with its time and flags in words", () => {
    render(<ReviewQueue entries={QUEUE} />);

    expect(screen.getByRole("heading", { name: "rook" })).toBeDefined();
    expect(screen.getByText("61h 20m")).toBeDefined();
    expect(screen.getByText("14h 6m straight, Tue 1 Dec, 07:40 to 21:46 UTC")).toBeDefined();
    expect(screen.getByText("61h 20m this week, usually 9h 30m")).toBeDefined();
    expect(screen.getAllByRole("link", { name: "Open account" })[0]?.getAttribute("href")).toBe(
      "/admin?tab=accounts&user=rook",
    );
  });

  it("dismisses flags with an optional note, and takes the account off the list", async () => {
    api.mockResolvedValueOnce(undefined);
    render(<ReviewQueue entries={QUEUE} />);

    fireEvent.click(screen.getAllByRole("button", { name: "Looks fine" })[0] as HTMLElement);
    fireEvent.change(screen.getByLabelText("Note for the audit log (optional)"), {
      target: { value: "Hackathon weekend" },
    });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Dismiss flags" }));
    });

    expect(api).toHaveBeenCalledWith("/v1/staff/users/rook/review-dismiss", {
      method: "POST",
      body: JSON.stringify({ note: "Hackathon weekend" }),
    });
    expect(screen.queryByRole("heading", { name: "rook" })).toBeNull();
    expect(screen.getByRole("status").textContent).toBe("rook's flags were dismissed.");
  });

  it("sends no note when none is written", async () => {
    api.mockResolvedValueOnce(undefined);
    render(<ReviewQueue entries={QUEUE} />);

    fireEvent.click(screen.getAllByRole("button", { name: "Looks fine" })[1] as HTMLElement);
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Dismiss flags" }));
    });

    expect(api).toHaveBeenCalledWith("/v1/staff/users/quill/review-dismiss", {
      method: "POST",
      body: "{}",
    });
  });

  it("hides with a required reason, and whether to show it to them", async () => {
    api.mockResolvedValueOnce(undefined);
    render(<ReviewQueue entries={QUEUE} />);

    fireEvent.click(screen.getAllByRole("button", { name: "Hide from board" })[0] as HTMLElement);
    const hide = screen.getByRole("button", { name: "Hide rook" }) as HTMLButtonElement;
    expect(hide.disabled).toBe(true);

    fireEvent.change(screen.getByLabelText("Reason"), {
      target: { value: "14 hours with no breaks" },
    });
    fireEvent.click(screen.getByLabelText("Show the reason to rook on their profile"));
    await act(async () => {
      fireEvent.click(hide);
    });

    expect(api).toHaveBeenCalledWith("/v1/staff/users/rook/leaderboard-hidden", {
      method: "PUT",
      body: JSON.stringify({ reason: "14 hours with no breaks", showReason: true }),
    });
    expect(screen.getByRole("status").textContent).toBe("rook was hidden from the board.");
  });

  it("shows the API's refusal and keeps the account", async () => {
    api.mockRejectedValueOnce(new Error("You can't act on staff ranked at or above you."));
    render(<ReviewQueue entries={QUEUE} />);

    fireEvent.click(screen.getAllByRole("button", { name: "Hide from board" })[0] as HTMLElement);
    fireEvent.change(screen.getByLabelText("Reason"), { target: { value: "x" } });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Hide rook" }));
    });

    expect(screen.getByRole("alert").textContent).toBe(
      "You can't act on staff ranked at or above you.",
    );
    expect(screen.getByRole("heading", { name: "rook" })).toBeDefined();
  });

  it("says when there's nothing to review", () => {
    render(<ReviewQueue entries={[]} />);

    expect(screen.getByRole("heading", { name: "Nothing to review" })).toBeDefined();
    expect(screen.getByText("Nothing looks off this week.")).toBeDefined();
  });
});
