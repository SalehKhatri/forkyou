// @vitest-environment jsdom
import type { FriendsResponse } from "@forkyou/shared";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { FriendsSettings } from "./friends-settings";

const api = vi.hoisted(() => vi.fn());
vi.mock("@/lib/api.client", () => ({ api }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));

afterEach(() => {
  cleanup();
  api.mockReset();
});

const SINCE = "2026-12-01T12:00:00.000Z";
const person = (username: string) => ({ username, avatarUrl: null, since: SINCE });
const EMPTY: FriendsResponse = { friends: [], incoming: [], outgoing: [], blocked: [], link: null };

const click = (name: string | RegExp) =>
  act(async () => {
    fireEvent.click(screen.getByRole("button", { name }));
  });
const group = (name: string) => screen.queryByRole("region", { name });

describe("FriendsSettings", () => {
  it("offers a friend link, and points to your profile for requests and friends", () => {
    render(<FriendsSettings initial={EMPTY} />);

    expect(screen.getByRole("heading", { name: "Friends" })).toBeDefined();
    expect(screen.getByRole("button", { name: "Make a friend link" })).toBeDefined();
    expect(screen.getByRole("link", { name: "your profile" }).getAttribute("href")).toBe(
      "/dashboard",
    );
  });

  it("lists the people you blocked, and leaves requests and friends to your profile", () => {
    render(
      <FriendsSettings
        initial={{
          ...EMPTY,
          incoming: [person("linus")],
          friends: [person("ada")],
          blocked: [person("eve")],
        }}
      />,
    );

    expect(within(group("Blocked") as HTMLElement).getByText("eve")).toBeDefined();
    expect(screen.queryByText("linus")).toBeNull();
    expect(screen.queryByText("ada")).toBeNull();
  });

  it("says when you haven't blocked anyone", () => {
    render(<FriendsSettings initial={{ ...EMPTY, friends: [person("ada")] }} />);

    expect(screen.getByText("You haven't blocked anyone.")).toBeDefined();
  });

  it("unblocks someone", async () => {
    api.mockResolvedValueOnce(undefined);
    render(<FriendsSettings initial={{ ...EMPTY, blocked: [person("eve")] }} />);

    await click("Unblock eve");

    expect(api).toHaveBeenCalledWith("/v1/friends/blocks/eve", { method: "DELETE" });
    expect(group("Blocked")).toBeNull();
  });

  it("makes a friend link and shows it once, on this site, to copy", async () => {
    api.mockResolvedValueOnce({ token: "t".repeat(43) });
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.assign(navigator, { clipboard: { writeText } });
    render(<FriendsSettings initial={EMPTY} />);

    await click("Make a friend link");
    await click("Copy link");

    const url = `http://localhost:3000/f/${"t".repeat(43)}`;
    expect(api).toHaveBeenCalledWith("/v1/me/friend-link", { method: "POST" });
    expect(screen.getByText(url)).toBeDefined();
    expect(writeText).toHaveBeenCalledWith(url);
    expect(screen.getByRole("button", { name: "Copied" })).toBeDefined();
  });

  it("moves focus to Copy link when a link is made, and back once you're done", async () => {
    api.mockResolvedValueOnce({ token: "t".repeat(43) });
    render(<FriendsSettings initial={EMPTY} />);

    await click("Make a friend link");
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Copy link" }));
    expect(screen.queryByRole("button", { name: "Turn it off" })).toBeNull();
    await click("Done");

    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Make a new link" }));
  });

  it("shows an existing link by date, with a new one or off as the choices", async () => {
    api.mockResolvedValueOnce(undefined);
    render(<FriendsSettings initial={{ ...EMPTY, link: { createdAt: SINCE } }} />);
    expect(screen.getByText(/^On since/)).toBeDefined();

    await click("Turn it off");

    expect(api).toHaveBeenCalledWith("/v1/me/friend-link", { method: "DELETE" });
    expect(screen.getByRole("button", { name: "Make a friend link" })).toBeDefined();
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Make a friend link" }));
  });

  it("says why a link change failed", async () => {
    api.mockRejectedValueOnce(new Error("Too many requests"));
    render(<FriendsSettings initial={EMPTY} />);

    await click("Make a friend link");

    expect(screen.getByRole("alert").textContent).toBe("Too many requests");
    expect(screen.getByRole("button", { name: "Make a friend link" })).toBeDefined();
  });
});
