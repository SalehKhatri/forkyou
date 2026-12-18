// @vitest-environment jsdom
import type { FriendsResponse } from "@forkyou/shared";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { FriendsSettings } from "./friends-settings";

const api = vi.hoisted(() => vi.fn());
vi.mock("@/lib/api.client", () => ({ api }));

afterEach(() => {
  cleanup();
  api.mockReset();
});

const SINCE = "2026-12-01T12:00:00.000Z";
const person = (username: string) => ({ username, avatarUrl: null, since: SINCE });
const EMPTY: FriendsResponse = { friends: [], incoming: [], outgoing: [], blocked: [], link: null };

const click = (name: string | RegExp, within_?: HTMLElement) =>
  act(async () => {
    fireEvent.click((within_ ? within(within_) : screen).getByRole("button", { name }));
  });
const group = (name: string) => screen.queryByRole("region", { name });

describe("FriendsSettings", () => {
  it("says how to start when there's nobody yet", () => {
    render(<FriendsSettings initial={EMPTY} />);

    expect(screen.getByRole("heading", { name: "Friends" })).toBeDefined();
    expect(screen.getByText(/No friends yet/)).toBeDefined();
    expect(screen.getByRole("button", { name: "Make a friend link" })).toBeDefined();
  });

  it("lists requests, friends and blocks in their own groups, linking only friends", () => {
    render(
      <FriendsSettings
        initial={{
          ...EMPTY,
          incoming: [person("linus")],
          outgoing: [person("ken")],
          friends: [person("ada")],
          blocked: [person("eve")],
        }}
      />,
    );

    expect(within(group("Requests for you") as HTMLElement).getByText("linus")).toBeDefined();
    expect(within(group("Requests you sent") as HTMLElement).getByText("ken")).toBeDefined();
    expect(within(group("Blocked") as HTMLElement).getByText("eve")).toBeDefined();
    expect(screen.getAllByRole("link").map((l) => l.getAttribute("href"))).toEqual(["/u/ada"]);
  });

  it("accepts a request, moving them to your friends", async () => {
    api.mockResolvedValueOnce(undefined);
    render(<FriendsSettings initial={{ ...EMPTY, incoming: [person("linus")] }} />);

    await click("Accept linus");

    expect(api).toHaveBeenCalledWith("/v1/friends/requests/linus/accept", { method: "POST" });
    expect(group("Requests for you")).toBeNull();
    expect(within(group("Your friends") as HTMLElement).getByText("linus")).toBeDefined();
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Remove linus" }));
    expect(screen.getByRole("status").textContent).toBe("You and linus are friends.");
  });

  it("declines a request, and cancels one you sent", async () => {
    api.mockResolvedValue(undefined);
    render(
      <FriendsSettings
        initial={{ ...EMPTY, incoming: [person("linus")], outgoing: [person("ken")] }}
      />,
    );

    await click("Decline linus");
    expect(document.activeElement).toBe(screen.getByRole("heading", { name: "Friends" }));
    await click("Cancel your request to ken");

    expect(api.mock.calls).toEqual([
      ["/v1/friends/requests/linus", { method: "DELETE" }],
      ["/v1/friends/requests/ken", { method: "DELETE" }],
    ]);
    expect(screen.getByText(/No friends yet/)).toBeDefined();
  });

  it("asks before removing a friend, and removes them", async () => {
    api.mockResolvedValueOnce(undefined);
    render(<FriendsSettings initial={{ ...EMPTY, friends: [person("ada")] }} />);

    await click("Remove ada");
    expect(api).not.toHaveBeenCalled();
    expect(screen.getByText(/They aren't told/).textContent).toBe(
      "Remove ada? They aren't told. Block them too and they can't ask again.",
    );
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Keep" }));
    await click(/^Remove$/);

    expect(api).toHaveBeenCalledWith("/v1/friends/ada", { method: "DELETE" });
    expect(group("Your friends")).toBeNull();
  });

  it("blocks someone who asked, moving them to Blocked", async () => {
    api.mockResolvedValueOnce({ blocked: true });
    render(<FriendsSettings initial={{ ...EMPTY, incoming: [person("eve")] }} />);

    await click("Block eve");

    expect(api).toHaveBeenCalledWith("/v1/friends/blocks", {
      method: "POST",
      body: JSON.stringify({ username: "eve" }),
    });
    expect(within(group("Blocked") as HTMLElement).getByText("eve")).toBeDefined();
  });

  it("says so when a block didn't take", async () => {
    api.mockResolvedValueOnce({ blocked: false });
    render(<FriendsSettings initial={{ ...EMPTY, incoming: [person("eve")] }} />);

    await click("Block eve");

    expect(group("Blocked")).toBeNull();
    expect(screen.getByRole("status").textContent).toContain("eve wasn't blocked");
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

  it("puts focus back on Remove when you keep a friend", async () => {
    render(<FriendsSettings initial={{ ...EMPTY, friends: [person("ada")] }} />);

    await click("Remove ada");
    await click("Keep");

    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Remove ada" }));
  });

  it("waits for one change before allowing another", async () => {
    api.mockReturnValueOnce(new Promise(() => {}));
    render(<FriendsSettings initial={{ ...EMPTY, incoming: [person("linus"), person("ken")] }} />);

    await click("Accept linus");

    expect(screen.getByRole("button", { name: "Decline linus" }).hasAttribute("disabled")).toBe(
      true,
    );
    expect(screen.getByRole("button", { name: "Accept ken" }).hasAttribute("disabled")).toBe(true);
    expect(
      screen.getByRole("button", { name: "Make a friend link" }).hasAttribute("disabled"),
    ).toBe(true);
  });

  it("says when each request was made, and since when you've been friends", () => {
    render(
      <FriendsSettings
        initial={{ ...EMPTY, incoming: [person("linus")], friends: [person("ada")] }}
      />,
    );

    expect(screen.getByText("Asked 1 Dec 2026")).toBeDefined();
    expect(screen.getByText("Friends since 1 Dec 2026")).toBeDefined();
  });

  it("shows an existing link by date, with a new one or off as the choices", async () => {
    api.mockResolvedValueOnce(undefined);
    render(<FriendsSettings initial={{ ...EMPTY, link: { createdAt: SINCE } }} />);
    expect(screen.getByText(/^On since/)).toBeDefined();

    await click("Turn it off");

    expect(api).toHaveBeenCalledWith("/v1/me/friend-link", { method: "DELETE" });
    expect(screen.getByRole("button", { name: "Make a friend link" })).toBeDefined();
  });

  it("says why a change failed", async () => {
    api.mockRejectedValueOnce(new Error("Friend request not found"));
    render(<FriendsSettings initial={{ ...EMPTY, incoming: [person("linus")] }} />);

    await click("Accept linus");

    expect(screen.getByRole("alert").textContent).toBe("Friend request not found");
    expect(within(group("Requests for you") as HTMLElement).getByText("linus")).toBeDefined();
  });
});
