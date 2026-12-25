// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PrivateProfileCard } from "./private-profile";

const api = vi.hoisted(() => vi.fn());
vi.mock("@/lib/api.client", () => ({ api }));
const refresh = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));

const ADA = { username: "ada", avatarUrl: null };

beforeEach(() => {
  window.matchMedia = vi
    .fn()
    .mockReturnValue({ matches: true }) as unknown as typeof window.matchMedia;
});
afterEach(() => {
  cleanup();
  api.mockReset();
  refresh.mockReset();
});

describe("PrivateProfileCard", () => {
  it("shows only who they are, that it's private, and Add friend", () => {
    render(<PrivateProfileCard profile={ADA} initial="none" />);

    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("ada");
    expect(screen.getByText("Private profile")).toBeDefined();
    expect(screen.getByRole("button", { name: "Add friend" })).toBeDefined();
    // None of the profile's sections: only the name is a heading.
    expect(screen.getAllByRole("heading").map((h) => h.textContent)).toEqual(["ada"]);
    expect(screen.queryByText(/this week/i)).toBeNull();
  });

  it("tells someone the owner blocked only that, with no pill or button (ADR 0030)", () => {
    render(<PrivateProfileCard profile={{ ...ADA, blockedYou: true }} initial="none" />);

    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("ada");
    expect(screen.getByText("ada has blocked you.")).toBeDefined();
    expect(screen.queryByText("Private profile")).toBeNull();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("sends a request by name, and Ember follows where you stand", async () => {
    api.mockResolvedValueOnce({ status: "pending" });
    render(<PrivateProfileCard profile={ADA} initial="none" />);

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Add friend" }));
    });

    expect(api).toHaveBeenCalledWith("/v1/friends/requests", {
      method: "POST",
      body: JSON.stringify({ username: "ada" }),
    });
    expect(screen.getByText("Sent. Once ada says yes, you'll see their profile.")).toBeDefined();
  });

  it("shows their whole profile once you're friends, by accepting their request here", async () => {
    api.mockResolvedValueOnce(undefined);
    render(<PrivateProfileCard profile={ADA} initial="incoming" />);

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Accept ada" }));
    });

    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it("doesn't reload the page for a request that's only sent", async () => {
    api.mockResolvedValueOnce({ status: "pending" });
    render(<PrivateProfileCard profile={ADA} initial="none" />);

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Add friend" }));
    });

    expect(refresh).not.toHaveBeenCalled();
  });

  it("shows no friend button on your own page, or when where you stand didn't load", () => {
    const { rerender } = render(<PrivateProfileCard profile={ADA} initial="self" />);
    expect(screen.queryByRole("button", { name: "Add friend" })).toBeNull();
    // The notice above your own page says it all; Ember stays out of it.
    expect(screen.queryByRole("button", { name: "Ember" })).toBeNull();

    rerender(<PrivateProfileCard key="unknown" profile={ADA} initial={null} />);
    expect(screen.queryByRole("button", { name: "Add friend" })).toBeNull();
  });
});
