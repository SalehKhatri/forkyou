// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { FriendPeople } from "./friend-groups";
import { FriendsPanel } from "./friends-panel";

const api = vi.hoisted(() => vi.fn());
vi.mock("@/lib/api.client", () => ({ api }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));

afterEach(() => {
  cleanup();
  api.mockReset();
  vi.unstubAllGlobals();
});

function stubObserver() {
  let report: IntersectionObserverCallback = () => {};
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      constructor(cb: IntersectionObserverCallback) {
        report = cb;
      }
      observe() {}
      disconnect() {}
    },
  );
  return () =>
    act(() =>
      report([{ isIntersecting: true } as IntersectionObserverEntry], {} as IntersectionObserver),
    );
}

const person = (username: string) => ({
  username,
  avatarUrl: null,
  since: "2026-12-01T00:00:00.000Z",
});
const lists = (over: Partial<FriendPeople>): FriendPeople => ({
  friends: [],
  incoming: [],
  outgoing: [],
  blocked: [],
  ...over,
});
const panel = (people: FriendPeople) =>
  render(<FriendsPanel initial={people} username="ada" hidden={false} />);
const click = (name: string | RegExp) =>
  act(async () => {
    fireEvent.click(screen.getByRole("button", { name }));
  });
const status = () => screen.getByRole("status").textContent;
const list = () => screen.getByRole("region", { name: "Your friends and requests" });

describe("FriendsPanel", () => {
  it("accepting your only request moves them to friends, says so, and focuses their row", async () => {
    api.mockResolvedValueOnce(undefined);
    panel(lists({ incoming: [person("grace")] }));

    await click("Accept grace");

    expect(screen.queryByRole("heading", { name: /Requests for you/ })).toBeNull();
    expect(screen.getByText("1 friend")).toBeDefined();
    expect(status()).toBe("You and grace are friends.");
    expect(document.activeElement).toBe(
      screen.getByRole("button", { name: "Remove grace as a friend" }),
    );
  });

  it("blocking a friend moves them to Blocked and focuses Unblock", async () => {
    api.mockResolvedValueOnce({ blocked: true });
    panel(lists({ friends: [person("linus")] }));

    await click("Block linus");
    await click(/^Block$/);

    // The card stays, now empty, and linus moves to Blocked.
    expect(screen.getByRole("heading", { name: "Your friends (0)" })).toBeDefined();
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Unblock linus" }));
  });

  it("explains a block that didn't take", async () => {
    api.mockResolvedValueOnce({ blocked: false });
    panel(lists({ friends: [person("linus")] }));

    await click("Block linus");
    await click(/^Block$/);

    expect(screen.getAllByText(/linus wasn't blocked/).length).toBeGreaterThan(0);
  });

  it("emptying a list announces it and keeps focus on the page, not lost", async () => {
    api.mockResolvedValueOnce(undefined);
    panel(lists({ outgoing: [person("ken")] }));

    await click("Cancel your request to ken");

    expect(status()).toBe("Cancelled your request to ken.");
    expect(document.activeElement).toBe(list());
  });

  it("opens one confirm at a time across the sections", async () => {
    panel(lists({ incoming: [person("eve")], friends: [person("linus")] }));

    await click("Block eve");
    await click("Remove linus as a friend");

    expect(screen.getAllByRole("button", { name: "Keep" })).toHaveLength(1);
    expect(
      within(screen.getByRole("group", { name: "Confirm for linus" })).getByRole("button", {
        name: "Remove friend",
      }),
    ).toBeDefined();
  });

  it("shows long lists 20 at a time, moving focus to the first new row", async () => {
    const many = Array.from({ length: 45 }, (_, i) =>
      person(`friend${String(i).padStart(2, "0")}`),
    );
    panel(lists({ friends: many }));
    const rows = () =>
      within(screen.getByRole("region", { name: "Your friends" })).getAllByRole("listitem");

    expect(rows()).toHaveLength(20);
    await click(/^Show 20 more/);
    expect(rows()).toHaveLength(40);
    await act(async () => {
      await new Promise((r) => requestAnimationFrame(() => r(null)));
    });
    expect(document.activeElement?.tagName).toBe("LI");
    expect(document.activeElement?.textContent).toContain("friend20");
    await click(/^Show 5 more/);
    expect(rows()).toHaveLength(45);
    expect(screen.queryByRole("button", { name: /^Show \d+ more/ })).toBeNull();
  });

  it("loads the next page of friends on its own as you scroll near the end", async () => {
    const nearTheEnd = stubObserver();
    const many = Array.from({ length: 25 }, (_, i) =>
      person(`friend${String(i).padStart(2, "0")}`),
    );
    panel(lists({ friends: many }));

    nearTheEnd();

    expect(
      within(screen.getByRole("region", { name: "Your friends" })).getAllByRole("listitem"),
    ).toHaveLength(25);
  });

  it("starts loading on its own once the list grows past a page, as after accepting someone", async () => {
    const nearTheEnd = stubObserver();
    api.mockResolvedValueOnce(undefined);
    const twenty = Array.from({ length: 20 }, (_, i) =>
      person(`friend${String(i).padStart(2, "0")}`),
    );
    panel(lists({ friends: twenty, incoming: [person("grace")] }));

    await click("Accept grace");
    nearTheEnd();

    expect(
      within(screen.getByRole("region", { name: "Your friends" })).getAllByRole("listitem"),
    ).toHaveLength(21);
  });

  it("shows five requests at first, so the rest of the page stays near the top", async () => {
    const asking = Array.from({ length: 8 }, (_, i) => person(`asker${i}`));
    panel(lists({ incoming: asking }));

    const requests = within(screen.getByRole("region", { name: "Requests for you" }));
    expect(requests.getAllByRole("listitem")).toHaveLength(5);
    expect(requests.getByRole("button", { name: /^Show 3 more/ })).toBeDefined();
  });

  it("names who an action failed for", async () => {
    api.mockRejectedValueOnce(new Error("Friend request not found"));
    panel(lists({ incoming: [person("grace")] }));

    await click("Accept grace");

    expect(screen.getByRole("alert").textContent).toBe(
      "Couldn't accept grace: Friend request not found",
    );
    expect(document.activeElement).toBe(screen.getByRole("alert"));
  });
});
