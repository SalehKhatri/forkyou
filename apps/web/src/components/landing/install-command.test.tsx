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
  });
});
