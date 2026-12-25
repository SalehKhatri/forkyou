// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { type FriendGroup, FriendGroups, type FriendPeople } from "./friend-groups";

const api = vi.hoisted(() => vi.fn());
vi.mock("@/lib/api.client", () => ({ api }));
const refresh = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));

afterEach(() => {
  cleanup();
  api.mockReset();
  refresh.mockReset();
});

const SINCE = "2026-12-01T12:00:00.000Z";
const person = (username: string) => ({ username, avatarUrl: null, since: SINCE });
const EMPTY: FriendPeople = { friends: [], incoming: [], outgoing: [], blocked: [] };
const ALL: FriendGroup[] = ["incoming", "outgoing", "friends", "blocked"];

/** Keeps the lists as a parent does. */
function Harness({ initial, groups = ALL }: { initial: FriendPeople; groups?: FriendGroup[] }) {
  const [people, setPeople] = useState(initial);
  return (
    <FriendGroups
      people={people}
      setPeople={setPeople}
      groups={groups}
      label="Your people"
      empty={<p>Nobody here</p>}
    />
  );
}

const click = (name: string | RegExp) =>
  act(async () => {
    fireEvent.click(screen.getByRole("button", { name }));
  });
const group = (name: string) => screen.queryByRole("region", { name });

describe("FriendGroups", () => {
  it("shows what's empty when every group asked for is", () => {
    render(<Harness initial={{ ...EMPTY, blocked: [person("eve")] }} groups={["friends"]} />);

    expect(screen.getByText("Nobody here")).toBeDefined();
    expect(screen.queryByText("eve")).toBeNull();
  });

  it("lists requests, friends and blocks in their own groups, linking only friends", () => {
    render(
      <Harness
        initial={{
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

  it("shows only the groups asked for", () => {
    render(
      <Harness
        initial={{ ...EMPTY, incoming: [person("linus")], blocked: [person("eve")] }}
        groups={["blocked"]}
      />,
    );

    expect(group("Requests for you")).toBeNull();
    expect(within(group("Blocked") as HTMLElement).getByText("eve")).toBeDefined();
  });

  it("accepts a request, moving them to your friends", async () => {
    api.mockResolvedValueOnce(undefined);
    render(<Harness initial={{ ...EMPTY, incoming: [person("linus")] }} />);

    await click("Accept linus");

    expect(api).toHaveBeenCalledWith("/v1/friends/requests/linus/accept", { method: "POST" });
    expect(group("Requests for you")).toBeNull();
    expect(within(group("Your friends") as HTMLElement).getByText("linus")).toBeDefined();
    expect(document.activeElement).toBe(
      screen.getByRole("button", { name: "Remove linus as a friend" }),
    );
    expect(screen.getByRole("status").textContent).toBe("You and linus are friends.");
  });

  it("declines a request, and cancels one you sent, focusing the list when a row leaves", async () => {
    api.mockResolvedValue(undefined);
    render(
      <Harness initial={{ ...EMPTY, incoming: [person("linus")], outgoing: [person("ken")] }} />,
    );

    await click("Decline linus");
    expect(document.activeElement).toBe(group("Your people"));
    await click("Cancel your request to ken");

    expect(api.mock.calls).toEqual([
      ["/v1/friends/requests/linus", { method: "DELETE" }],
      ["/v1/friends/requests/ken", { method: "DELETE" }],
    ]);
    expect(screen.getByText("Nobody here")).toBeDefined();
  });

  it("asks before removing a friend, and removes them", async () => {
    api.mockResolvedValueOnce(undefined);
    render(<Harness initial={{ ...EMPTY, friends: [person("ada")] }} />);

    await click("Remove ada as a friend");
    expect(api).not.toHaveBeenCalled();
    expect(screen.getByText(/They aren't told/).textContent).toBe(
      "Remove ada as a friend? They aren't told, and either of you can ask again.",
    );
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Keep" }));
    await click(/^Remove friend$/);

    expect(api).toHaveBeenCalledWith("/v1/friends/ada", { method: "DELETE" });
    expect(group("Your friends")).toBeNull();
  });

  it("puts focus back on the button you came from when you keep a friend", async () => {
    render(<Harness initial={{ ...EMPTY, friends: [person("ada")] }} />);

    await click("Remove ada as a friend");
    await click("Keep");
    expect(document.activeElement).toBe(
      screen.getByRole("button", { name: "Remove ada as a friend" }),
    );

    // Escape leaves a confirm too, back on the button you came from.
    await click("Remove ada as a friend");
    fireEvent.keyDown(screen.getByRole("button", { name: "Keep" }), { key: "Escape" });
    expect(screen.queryByRole("button", { name: "Keep" })).toBeNull();
    expect(document.activeElement).toBe(
      screen.getByRole("button", { name: "Remove ada as a friend" }),
    );

    await click("Block ada");
    await click("Keep");
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Block ada" }));
  });

  it("puts Block first and marks it as dangerous, before the quiet Remove friend", () => {
    render(<Harness initial={{ ...EMPTY, friends: [person("ada")] }} />);
    const row = within(group("Your friends") as HTMLElement);
    const [first, second] = row.getAllByRole("button");

    expect(first?.getAttribute("aria-label")).toBe("Block ada");
    expect(first?.className).toContain("danger");
    expect(second?.getAttribute("aria-label")).toBe("Remove ada as a friend");
  });

  it("asks before blocking a friend, saying what a block does, then blocks", async () => {
    api.mockResolvedValueOnce({ blocked: true });
    render(<Harness initial={{ ...EMPTY, friends: [person("ada")] }} />);

    await click("Block ada");
    expect(api).not.toHaveBeenCalled();
    expect(screen.getByText(/can't ask you again/).textContent).toContain("Block ada?");
    await click(/^Block$/);

    expect(api).toHaveBeenCalledWith("/v1/friends/blocks", {
      method: "POST",
      body: JSON.stringify({ username: "ada" }),
    });
    expect(group("Your friends")).toBeNull();
    expect(within(group("Blocked") as HTMLElement).getByText("ada")).toBeDefined();
  });

  it("blocks someone who asked, moving them to Blocked", async () => {
    api.mockResolvedValueOnce({ blocked: true });
    render(<Harness initial={{ ...EMPTY, incoming: [person("eve")] }} />);

    await click("Block eve");
    expect(api).not.toHaveBeenCalled();
    await click(/^Block$/);

    expect(api).toHaveBeenCalledWith("/v1/friends/blocks", {
      method: "POST",
      body: JSON.stringify({ username: "eve" }),
    });
    expect(within(group("Blocked") as HTMLElement).getByText("eve")).toBeDefined();
  });

  it("says so when a block didn't take", async () => {
    api.mockResolvedValueOnce({ blocked: false });
    render(<Harness initial={{ ...EMPTY, incoming: [person("eve")] }} />);

    await click("Block eve");
    await click(/^Block$/);

    expect(group("Blocked")).toBeNull();
    expect(screen.getByRole("status").textContent).toContain("eve wasn't blocked");
  });

  it("unblocks someone", async () => {
    api.mockResolvedValueOnce(undefined);
    render(<Harness initial={{ ...EMPTY, blocked: [person("eve")] }} />);

    await click("Unblock eve");

    expect(api).toHaveBeenCalledWith("/v1/friends/blocks/eve", { method: "DELETE" });
    expect(group("Blocked")).toBeNull();
  });

  it("waits for one change before allowing another", async () => {
    api.mockReturnValueOnce(new Promise(() => {}));
    render(<Harness initial={{ ...EMPTY, incoming: [person("linus"), person("ken")] }} />);

    await click("Accept linus");

    expect(screen.getByRole("button", { name: "Decline linus" }).hasAttribute("disabled")).toBe(
      true,
    );
    expect(screen.getByRole("button", { name: "Accept ken" }).hasAttribute("disabled")).toBe(true);
  });

  it("says when each request was made, and since when you've been friends", () => {
    render(
      <Harness initial={{ ...EMPTY, incoming: [person("linus")], friends: [person("ada")] }} />,
    );

    expect(screen.getByText("Asked 1 Dec 2026")).toBeDefined();
    expect(screen.getByText("Since 1 Dec 2026")).toBeDefined();
  });

  it("refreshes the page's data after a change, so going Back doesn't show the old lists", async () => {
    api.mockResolvedValueOnce(undefined);
    render(<Harness initial={{ ...EMPTY, incoming: [person("linus")] }} />);

    await click("Decline linus");

    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it("tells the rest of the page your friends changed, so a count elsewhere follows", async () => {
    api.mockResolvedValueOnce(undefined);
    const heard = vi.fn();
    window.addEventListener("forkyou:friends-changed", heard);
    render(<Harness initial={{ ...EMPTY, incoming: [person("linus")] }} />);

    await click("Accept linus");
    window.removeEventListener("forkyou:friends-changed", heard);

    expect(heard).toHaveBeenCalledTimes(1);
  });

  it("says why a change failed", async () => {
    api.mockRejectedValueOnce(new Error("Friend request not found"));
    render(<Harness initial={{ ...EMPTY, incoming: [person("linus")] }} />);

    await click("Accept linus");

    expect(screen.getByRole("alert").textContent).toBe("Friend request not found");
    expect(within(group("Requests for you") as HTMLElement).getByText("linus")).toBeDefined();
    expect(refresh).not.toHaveBeenCalled();
  });
});
