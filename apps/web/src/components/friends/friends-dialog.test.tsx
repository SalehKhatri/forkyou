// @vitest-environment jsdom
import type { FriendsResponse } from "@forkyou/shared";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { FriendsDialog } from "./friends-dialog";

const api = vi.hoisted(() => vi.fn());
vi.mock("@/lib/api.client", () => ({ api }));
const nav = vi.hoisted(() => ({ params: new URLSearchParams(), replace: vi.fn() }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn(), replace: nav.replace }),
  useSearchParams: () => nav.params,
  usePathname: () => "/dashboard",
}));

afterEach(() => {
  cleanup();
  api.mockReset();
  nav.params = new URLSearchParams();
  nav.replace.mockReset();
});

const SINCE = "2026-12-01T12:00:00.000Z";
const person = (username: string) => ({ username, avatarUrl: null, since: SINCE });
const EMPTY: FriendsResponse = { friends: [], incoming: [], outgoing: [], blocked: [], link: null };

const click = (name: string | RegExp) =>
  act(async () => {
    fireEvent.click(screen.getByRole("button", { name }));
  });

describe("FriendsDialog", () => {
  it("counts your friends on the button", () => {
    render(<FriendsDialog initial={{ ...EMPTY, friends: [person("ada"), person("ken")] }} />);

    expect(screen.getByRole("button", { name: "2 friends" }).textContent).toBe("2 friends");
  });

  it("counts requests waiting for you beside them", () => {
    render(
      <FriendsDialog
        initial={{ ...EMPTY, friends: [person("ada")], incoming: [person("linus")] }}
      />,
    );

    expect(screen.getByRole("button", { name: "1 friend, 1 request for you" }).textContent).toBe(
      "1 friend1",
    );
  });

  it("opens on your requests and friends, leaving blocks and the link to Settings", async () => {
    render(
      <FriendsDialog
        initial={{
          ...EMPTY,
          incoming: [person("linus")],
          friends: [person("ada")],
          blocked: [person("eve")],
        }}
      />,
    );

    await click(/^1 friend/);

    const dialog = screen.getByRole("dialog", { name: "Friends" });
    expect(within(dialog).getByText("linus")).toBeDefined();
    expect(within(dialog).getByText("ada")).toBeDefined();
    expect(within(dialog).queryByText("eve")).toBeNull();
    expect(within(dialog).getByRole("link", { name: "Settings" }).getAttribute("href")).toBe(
      "/settings#friends",
    );
  });

  it("says how to start when there's nobody yet", async () => {
    render(<FriendsDialog initial={EMPTY} />);

    await click("0 friends");

    expect(screen.getByText(/No friends yet/)).toBeDefined();
  });

  it("moves focus to the list after blocking someone, since Blocked isn't shown here", async () => {
    api.mockResolvedValueOnce({ blocked: true });
    render(<FriendsDialog initial={{ ...EMPTY, incoming: [person("eve")] }} />);

    await click("0 friends, 1 request for you");
    await click("Block eve");

    expect(screen.queryByText("eve")).toBeNull();
    expect(document.activeElement).toBe(
      screen.getByRole("region", { name: "Your requests and friends" }),
    );
    // The page behind a modal is hidden from screen readers while it's open.
    expect(screen.getByRole("button", { name: "0 friends", hidden: true })).toBeDefined();
  });

  it("keeps the count and the lists in step with what you change, after closing too", async () => {
    api.mockResolvedValueOnce(undefined);
    render(<FriendsDialog initial={{ ...EMPTY, incoming: [person("linus")] }} />);

    await click("0 friends, 1 request for you");
    await click("Accept linus");
    await click("Close");

    expect(screen.queryByRole("dialog")).toBeNull();
    await click("1 friend");
    expect(
      within(screen.getByRole("dialog")).getByText("Friends since", { exact: false }),
    ).toBeDefined();
  });

  it("opens when the address asks for it, and takes that back off when closed", async () => {
    nav.params = new URLSearchParams("friends");
    render(<FriendsDialog initial={{ ...EMPTY, incoming: [person("linus")] }} />);

    expect(screen.getByRole("dialog", { name: "Friends" })).toBeDefined();
    await click("Close");

    expect(nav.replace).toHaveBeenCalledWith("/dashboard", { scroll: false });
  });

  it("starts again from fresh server data, like a request that arrived live", () => {
    const { rerender } = render(<FriendsDialog initial={EMPTY} />);
    expect(screen.getByRole("button", { name: "0 friends" })).toBeDefined();

    rerender(<FriendsDialog initial={{ ...EMPTY, incoming: [person("linus")] }} />);

    expect(screen.getByRole("button", { name: "0 friends, 1 request for you" })).toBeDefined();
  });
});
