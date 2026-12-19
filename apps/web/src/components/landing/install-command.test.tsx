// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { InstallCommand } from "./install-command";

afterEach(cleanup);

describe("InstallCommand", () => {
  it("shows the command and copies it, then says so", async () => {
    const writeText = vi.fn(async () => {});
    Object.assign(navigator, { clipboard: { writeText } });
    render(<InstallCommand />);

    expect(
      screen.getByText(/--install-extension/).closest("span")?.parentElement?.textContent,
    ).toBe("$ code --install-extension ForkYou.forkyou");
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Copy" }));
    });

    expect(writeText).toHaveBeenCalledWith("code --install-extension ForkYou.forkyou");
    expect(screen.getByRole("button", { name: "Copied" })).toBeDefined();
    expect(screen.getByRole("status").textContent).toBe(
      "Copied. Paste it into a terminal to install ForkYou.",
    );
  });

  it("goes back to Copy when the toast leaves, after 3 s or when dismissed", async () => {
    vi.useFakeTimers();
    Object.assign(navigator, { clipboard: { writeText: vi.fn(async () => {}) } });
    render(<InstallCommand />);
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Copy" }));
    });

    act(() => {
      vi.advanceTimersByTime(3000);
    });
    const afterTimeout = screen.queryByRole("button", { name: "Copy" });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Copy" }));
    });
    fireEvent.click(screen.getByRole("button", { name: "Dismiss" }));
    vi.useRealTimers();

    expect(afterTimeout).not.toBeNull();
    expect(screen.getByRole("button", { name: "Copy" })).toBeDefined();
    expect(screen.queryByRole("status")).toBeNull();
  });
});
