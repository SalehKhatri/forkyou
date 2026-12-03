// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { isCurrent, NavLinks } from "./nav-links";

const pathname = vi.hoisted(() => ({ value: "/" }));
vi.mock("next/navigation", () => ({ usePathname: () => pathname.value }));

afterEach(cleanup);

const LINKS = [
  { href: "/leaderboard", label: "Leaderboard" },
  { href: "/dashboard", label: "Profile" },
];

describe("isCurrent", () => {
  it("matches the page itself and pages under it", () => {
    expect(isCurrent("/dashboard", "/dashboard")).toBe(true);
    expect(isCurrent("/dashboard/week", "/dashboard")).toBe(true);
  });

  it("doesn't match a page that only starts with the same letters", () => {
    expect(isCurrent("/dashboards", "/dashboard")).toBe(false);
    expect(isCurrent("/", "/dashboard")).toBe(false);
  });
});

describe("NavLinks", () => {
  it("marks the current page for screen readers", () => {
    pathname.value = "/leaderboard";
    render(<NavLinks links={LINKS} />);

    expect(screen.getByRole("link", { name: "Leaderboard" }).getAttribute("aria-current")).toBe(
      "page",
    );
    expect(screen.getByRole("link", { name: "Profile" }).hasAttribute("aria-current")).toBe(false);
  });

  it("marks nothing on a page that isn't in the nav", () => {
    pathname.value = "/settings";
    render(<NavLinks links={LINKS} />);

    expect(screen.getByRole("link", { name: "Leaderboard" }).hasAttribute("aria-current")).toBe(
      false,
    );
    expect(screen.getByRole("link", { name: "Profile" }).hasAttribute("aria-current")).toBe(false);
  });
});
