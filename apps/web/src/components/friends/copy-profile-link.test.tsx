// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CopyProfileLink } from "./copy-profile-link";

afterEach(cleanup);

describe("CopyProfileLink", () => {
  it("copies your profile's full address and says it did", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.assign(navigator, { clipboard: { writeText } });
    render(<CopyProfileLink username="ada" />);

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Copy your profile link" }));
    });

    expect(writeText).toHaveBeenCalledWith(`${window.location.origin}/u/ada`);
    expect(screen.getByRole("button", { name: "Copied" })).toBeDefined();
  });

  it("says so when it couldn't copy", async () => {
    Object.assign(navigator, {
      clipboard: { writeText: vi.fn().mockRejectedValue(new Error("no")) },
    });
    render(<CopyProfileLink username="ada" />);

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Copy your profile link" }));
    });

    expect(screen.getByRole("button", { name: "Couldn't copy" })).toBeDefined();
  });
});
