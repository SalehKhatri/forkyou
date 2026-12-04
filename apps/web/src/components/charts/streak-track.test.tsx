// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Streak } from "./streak-track";

beforeEach(() => {
  window.matchMedia = vi
    .fn()
    .mockReturnValue({ matches: true }) as unknown as typeof window.matchMedia;
});
afterEach(cleanup);

describe("Streak", () => {
  it("shows the streak, when it started and the record", () => {
    render(<Streak streak={{ current: 12, longest: 19 }} codedToday today="2026-11-20" />);

    expect(screen.getByRole("region", { name: "Streak" })).toBeDefined();
    expect(screen.getByText("12 days")).toBeDefined();
    expect(screen.getByText("Code any time tomorrow to make it 13.")).toBeDefined();
    expect(screen.getByText("Started").nextElementSibling?.textContent).toBe("Mon 9 Nov");
    expect(screen.getByText("Longest").nextElementSibling?.textContent).toBe("19 days");
  });

  it("describes the track for screen readers", () => {
    render(<Streak streak={{ current: 12, longest: 19 }} codedToday today="2026-11-20" />);

    expect(
      screen.getByRole("img", {
        name: "A 12-day streak. Your record, 19 days, is marked on the track 7 days ahead.",
      }),
    ).toBeDefined();
  });

  it("leaves out the start without a streak", () => {
    render(<Streak streak={{ current: 0, longest: 5 }} codedToday={false} today="2026-11-20" />);

    expect(screen.getByText("0 days")).toBeDefined();
    expect(screen.getByText("Code today to start one.")).toBeDefined();
    expect(screen.queryByText("Started")).toBeNull();
    expect(
      screen.getByRole("img", { name: "No streak right now. Your record is 5 days." }),
    ).toBeDefined();
  });
});
