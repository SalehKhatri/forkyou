// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { ShareNudge } from "./share-nudge";

afterEach(() => {
  cleanup();
  window.localStorage.clear();
});

const NUDGE = {
  card: "best" as const,
  text: "6h 12m, your longest day this year.",
  key: "best:2026-12-03",
};

describe("ShareNudge", () => {
  it("says what's worth posting, with a way to share it", () => {
    render(<ShareNudge nudge={NUDGE} entry={null} />);

    expect(screen.getByText("6h 12m, your longest day this year.")).toBeDefined();
    expect(screen.getByRole("button", { name: "Share it" })).toBeDefined();
  });

  it("shows each nudge once, not again on the next visit", () => {
    render(<ShareNudge nudge={NUDGE} entry={null} />);
    cleanup();

    render(<ShareNudge nudge={NUDGE} entry={null} />);

    expect(screen.queryByText("6h 12m, your longest day this year.")).toBeNull();
  });

  it("shows a new moment even after an old one", () => {
    render(<ShareNudge nudge={NUDGE} entry={null} />);
    cleanup();

    render(
      <ShareNudge
        nudge={{ ...NUDGE, key: "streak:bonfire", text: "Bonfire, and 30 days in a row." }}
        entry={null}
      />,
    );

    expect(screen.getByText("Bonfire, and 30 days in a row.")).toBeDefined();
  });
});
