// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const nav = vi.hoisted(() => ({ pathname: "/" }));
vi.mock("next/navigation", () => ({ usePathname: () => nav.pathname }));

const { SignInLink } = await import("./sign-in-link");

afterEach(cleanup);

describe("SignInLink", () => {
  it("offers sign-in everywhere but /login, which is itself a sign-in", () => {
    nav.pathname = "/leaderboard";
    const { unmount } = render(<SignInLink />);
    expect(screen.getByRole("link", { name: "Sign in" }).getAttribute("href")).toBe("/login");
    unmount();

    nav.pathname = "/login";
    render(<SignInLink />);
    expect(screen.queryByRole("link", { name: "Sign in" })).toBeNull();
  });
});
