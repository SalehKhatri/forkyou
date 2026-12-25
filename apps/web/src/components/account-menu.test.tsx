// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { AccountMenu } from "./account-menu";

const signOut = vi.hoisted(() => vi.fn(async () => {}));
vi.mock("@/lib/use-sign-out", () => ({ useSignOut: () => signOut }));
const notifications = vi.hoisted(() => ({
  value: { incoming: 0, toast: null as null | Record<string, unknown>, dismiss: vi.fn() },
}));
vi.mock("./friends/use-friend-notifications", () => ({
  useFriendNotifications: () => notifications.value,
}));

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
  notifications.value = { incoming: 0, toast: null, dismiss: vi.fn() };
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
  it("remembers who's signed in, in this browser only, for the sign-in page's hint", () => {
    render(<AccountMenu username="ada" name="Ada" avatarUrl="https://a.example/ada.png" />);

    expect(JSON.parse(window.localStorage.getItem("fy-last-account") ?? "null")).toEqual({
      username: "ada",
      avatarUrl: "https://a.example/ada.png",
    });
  });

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

  it("links to your friends, without a count when nobody's asking", () => {
    open();

    expect(screen.getByRole("menuitem", { name: "Friends" }).getAttribute("href")).toBe("/friends");
  });

  it("counts requests waiting for you on the avatar and on Friends", () => {
    notifications.value = { ...notifications.value, incoming: 2 };
    render(<AccountMenu username="ada" name="Ada" avatarUrl={null} />);
    const trigger = screen.getByRole("button", { name: "Your account, 2 friend requests" });
    act(() => {
      fireEvent.keyDown(trigger, { key: "Enter" });
    });

    expect(trigger.textContent).toContain("2");
    expect(screen.getByRole("menuitem", { name: "Friends, 2 friend requests" })).toBeDefined();
  });

  it("shows a friend toast, and dismisses it", () => {
    const dismiss = vi.fn();
    notifications.value = {
      incoming: 1,
      toast: {
        key: "request:linus",
        text: "linus sent you a friend request.",
        username: "linus",
        avatarUrl: null,
      },
      dismiss,
    };
    render(<AccountMenu username="ada" name="Ada" avatarUrl={null} />);

    expect(screen.getByRole("status").textContent).toContain("linus sent you a friend request.");
    act(() => {
      fireEvent.click(screen.getByRole("button", { name: "Dismiss" }));
    });
    expect(dismiss).toHaveBeenCalledTimes(1);
  });

  it("offers an optional View link to the Friends page, which also dismisses the toast", () => {
    const dismiss = vi.fn();
    notifications.value = {
      incoming: 1,
      toast: {
        key: "request:linus",
        text: "linus sent you a friend request.",
        username: "linus",
        avatarUrl: null,
      },
      dismiss,
    };
    render(<AccountMenu username="ada" name="Ada" avatarUrl={null} />);
    const view = screen.getByRole("link", { name: "View" });

    expect(view.getAttribute("href")).toBe("/friends");
    fireEvent.click(view);
    expect(dismiss).toHaveBeenCalledTimes(1);
  });
});
