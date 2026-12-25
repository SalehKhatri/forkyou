// @vitest-environment jsdom
import type { MeResponse } from "@forkyou/shared";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const server = vi.hoisted(() => ({ getMe: vi.fn() }));
vi.mock("@/lib/api.server", () => server);
const navigation = vi.hoisted(() => ({
  redirect: vi.fn((to: string) => {
    throw new Error(`NEXT_REDIRECT ${to}`);
  }),
}));
vi.mock("next/navigation", () => navigation);

const { default: LoginPage } = await import("./page");
const { rememberAccount } = await import("@/lib/last-account");

const page = (searchParams: { error?: string; next?: string }) =>
  LoginPage({ searchParams: Promise.resolve(searchParams) });

afterEach(() => {
  cleanup();
  server.getMe.mockReset();
  window.localStorage.clear();
});

describe("/login", () => {
  it("signs in and comes back to the friend link or profile you came from", async () => {
    server.getMe.mockResolvedValueOnce(null);

    render(await page({ next: "/u/ada" }));

    expect(screen.getByRole("link", { name: "Continue with GitHub" }).getAttribute("href")).toBe(
      "/api/auth/github?next=%2Fu%2Fada",
    );
  });

  it("ignores a next that sign-in doesn't allow", async () => {
    server.getMe.mockResolvedValueOnce(null);

    render(await page({ next: "//example.com" }));

    expect(screen.getByRole("link", { name: "Continue with GitHub" }).getAttribute("href")).toBe(
      "/api/auth/github",
    );
  });

  it("sends you straight there when you're already signed in", async () => {
    server.getMe.mockResolvedValueOnce({ username: "linus" } as MeResponse);

    await expect(page({ next: "/u/ada" })).rejects.toThrow("NEXT_REDIRECT /u/ada");
  });

  it("sends you to the leaderboard when there's nowhere allowed to go back to", async () => {
    server.getMe.mockResolvedValueOnce({ username: "linus" } as MeResponse);

    await expect(page({ next: "https://example.com" })).rejects.toThrow(
      "NEXT_REDIRECT /leaderboard",
    );
  });

  it("offers a different GitHub account, keeping where to come back to", async () => {
    server.getMe.mockResolvedValueOnce(null);

    render(await page({ next: "/u/ada" }));

    expect(
      screen.getByRole("link", { name: "Use a different GitHub account" }).getAttribute("href"),
    ).toBe("/api/auth/github?next=%2Fu%2Fada&prompt=select_account");
  });

  it("explains an expired sign-in", async () => {
    server.getMe.mockResolvedValueOnce(null);

    render(await page({ error: "state" }));

    expect(screen.getByRole("alert").textContent).toBe(
      "Your sign-in link expired. Please try again.",
    );
  });

  it("keeps the main button to the usual sign-in, without GitHub's account picker", async () => {
    server.getMe.mockResolvedValueOnce(null);

    render(await page({}));

    expect(screen.getByRole("link", { name: "Continue with GitHub" }).getAttribute("href")).toBe(
      "/api/auth/github",
    );
  });

  it("offers to continue as the account last signed in on this browser", async () => {
    server.getMe.mockResolvedValue(null);
    rememberAccount({ username: "ada", avatarUrl: null });

    render(await page({ next: "/u/ada" }));

    // The whole card is the link, named by what it shows.
    const go = await screen.findByRole("link", {
      name: /^Last signed in\s*ada\s*, continue with GitHub$/,
    });
    expect(go.getAttribute("href")).toBe("/api/auth/github?next=%2Fu%2Fada");
    expect(screen.queryByRole("link", { name: "Continue with GitHub" })).toBeNull();
  });
});
