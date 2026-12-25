// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const nav = vi.hoisted(() => ({ pathname: "/" }));
vi.mock("next/navigation", () => ({ usePathname: () => nav.pathname }));

const { SignInLink } = await import("./sign-in-link");

afterEach(cleanup);

describe("SignInLink", () => {
  it("offers sign-in everywhere but the pages that are themselves a sign-in", () => {
    nav.pathname = "/leaderboard";
    const { unmount } = render(<SignInLink />);
    expect(screen.getByRole("link", { name: "Sign in" }).getAttribute("href")).toBe("/login");
    unmount();

    for (const page of ["/login", "/f/abcdefghijklmnopqrstuvwxyz"]) {
      nav.pathname = page;
      render(<SignInLink />);
      expect(screen.queryByRole("link", { name: "Sign in" })).toBeNull();
      cleanup();
    }
  });
});
