// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { AccountMenu } from "./account-menu";

const signOut = vi.hoisted(() => vi.fn(async () => {}));
vi.mock("@/lib/use-sign-out", () => ({ useSignOut: () => signOut }));

// jsdom lacks the layout APIs Radix's positioning uses; they don't affect what's tested here.
beforeAll(() => {
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver;
  Element.prototype.scrollIntoView ??= () => {};
});

afterEach(() => {
  cleanup();
  signOut.mockClear();
});

function open() {
  render(<AccountMenu username="ada" name="Ada" avatarUrl={null} />);
  const trigger = screen.getByRole("button", { name: "Your account" });
  act(() => {
    fireEvent.keyDown(trigger, { key: "Enter" });
  });
  return trigger;
}

describe("AccountMenu", () => {
  it("starts closed", () => {
    render(<AccountMenu username="ada" name="Ada" avatarUrl={null} />);

    expect(screen.getByRole("button", { name: "Your account" }).getAttribute("aria-expanded")).toBe(
      "false",
    );
    expect(screen.queryByRole("menu")).toBeNull();
  });

  it("opens from the keyboard with your name, handle and the account links", () => {
    open();

    const menu = screen.getByRole("menu");
    expect(menu.textContent).toContain("Ada");
    expect(menu.textContent).toContain("@ada");
    expect(screen.getByRole("menuitem", { name: "Profile" }).getAttribute("href")).toBe(
      "/dashboard",
    );
    expect(screen.getByRole("menuitem", { name: "Settings" }).getAttribute("href")).toBe(
      "/settings",
    );
  });

  it("falls back to the username when there's no name", () => {
    render(<AccountMenu username="linus" name={null} avatarUrl={null} />);
    act(() => {
      fireEvent.keyDown(screen.getByRole("button", { name: "Your account" }), { key: "Enter" });
    });

    expect(screen.getByRole("menu").textContent).toContain("linus@linus");
  });

  it("signs out when Sign out is chosen", () => {
    open();

    act(() => {
      fireEvent.click(screen.getByRole("menuitem", { name: "Sign out" }));
    });

    expect(signOut).toHaveBeenCalledTimes(1);
  });

  it("closes on Escape", () => {
    const trigger = open();

    act(() => {
      fireEvent.keyDown(screen.getByRole("menu"), { key: "Escape" });
    });

    expect(screen.queryByRole("menu")).toBeNull();
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
  });
});
