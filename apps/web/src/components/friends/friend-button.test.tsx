// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { FriendButton } from "./friend-button";

const api = vi.hoisted(() => vi.fn());
vi.mock("@/lib/api.client", () => ({ api }));
const router = vi.hoisted(() => ({ refresh: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));

afterEach(() => {
  cleanup();
  api.mockReset();
  router.refresh.mockReset();
});

async function choose(item: string) {
  await act(async () => {
    fireEvent.keyDown(screen.getByRole("button", { name: "More for ada" }), { key: "Enter" });
  });
  await act(async () => {
    fireEvent.keyDown(screen.getByRole("menuitem", { name: item }), { key: "Enter" });
  });
}

const click = (name: string | RegExp) =>
  act(async () => {
    fireEvent.click(screen.getByRole("button", { name }));
  });

describe("FriendButton", () => {
  it("signs you in and brings you back when you're signed out", () => {
    render(<FriendButton username="ada" initial="signed-out" returnTo="/u/ada" />);

    expect(screen.getByRole("link", { name: "Add friend" }).getAttribute("href")).toBe(
      "/api/auth/github?next=%2Fu%2Fada",
    );
  });

  it("sends a request by name, then shows it's sent", async () => {
    api.mockResolvedValueOnce({ status: "pending" });
    render(<FriendButton username="ada" initial="none" returnTo="/u/ada" />);

    await click("Add friend");

    expect(api).toHaveBeenCalledWith("/v1/friends/requests", {
      method: "POST",
      body: JSON.stringify({ username: "ada" }),
    });
    expect(screen.getByText("Request sent")).toBeDefined();
  });

  it("shows friends at once when they had already asked you", async () => {
    api.mockResolvedValueOnce({ status: "friends" });
    render(<FriendButton username="ada" initial="none" returnTo="/u/ada" />);

    await click("Add friend");

    expect(screen.getByText("Friends")).toBeDefined();
  });

  it("cancels your request", async () => {
    api.mockResolvedValueOnce(undefined);
    render(<FriendButton username="ada" initial="outgoing" returnTo="/u/ada" />);

    await click("Cancel your request to ada");

    expect(api).toHaveBeenCalledWith("/v1/friends/requests/ada", { method: "DELETE" });
    expect(screen.getByRole("button", { name: "Add friend" })).toBeDefined();
  });

  it("accepts or declines their request", async () => {
    api.mockResolvedValueOnce(undefined);
    const { unmount } = render(
      <FriendButton username="ada" initial="incoming" returnTo="/u/ada" />,
    );

    await click("Accept ada");

    expect(api).toHaveBeenCalledWith("/v1/friends/requests/ada/accept", { method: "POST" });
    expect(screen.getByText("Friends")).toBeDefined();
    unmount();

    api.mockResolvedValueOnce(undefined);
    render(<FriendButton username="ada" initial="incoming" returnTo="/u/ada" />);
    await click("Decline ada");

    expect(api).toHaveBeenLastCalledWith("/v1/friends/requests/ada", { method: "DELETE" });
    expect(screen.getByRole("button", { name: "Add friend" })).toBeDefined();
  });

  describe("on a friend's profile (ADR 0030, decision 16)", () => {
    it("offers Remove friend and Block in a menu beside the Friends pill", async () => {
      render(<FriendButton username="ada" initial="friends" returnTo="/u/ada" />);
      expect(screen.getByText("Friends")).toBeDefined();

      await act(async () => {
        fireEvent.keyDown(screen.getByRole("button", { name: "More for ada" }), { key: "Enter" });
      });

      expect(screen.getAllByRole("menuitem").map((i) => i.textContent)).toEqual([
        "Remove friend",
        "Block",
      ]);
    });

    it("asks before removing, then removes and shows the page again as a non-friend", async () => {
      api.mockResolvedValueOnce(undefined);
      render(<FriendButton username="ada" initial="friends" returnTo="/u/ada" />);

      await choose("Remove friend");
      expect(api).not.toHaveBeenCalled();
      expect(screen.getByText(/They aren't told, and either of you can ask again/)).toBeDefined();
      await click("Remove friend");

      expect(api).toHaveBeenCalledWith("/v1/friends/ada", { method: "DELETE" });
      expect(screen.getByRole("button", { name: "Add friend" })).toBeDefined();
      expect(screen.getByRole("status").textContent).toBe("You're no longer friends with ada.");
      expect(router.refresh).toHaveBeenCalled();
    });

    it("asks before blocking, then blocks", async () => {
      api.mockResolvedValueOnce({ blocked: true });
      render(<FriendButton username="ada" initial="friends" returnTo="/u/ada" />);

      await choose("Block");
      expect(screen.getByText(/You stop being friends, they can't ask you again/)).toBeDefined();
      await click("Block");

      expect(api).toHaveBeenCalledWith("/v1/friends/blocks", {
        method: "POST",
        body: JSON.stringify({ username: "ada" }),
      });
      expect(screen.getByRole("link", { name: "Unblock on your Friends page" })).toBeDefined();
      expect(screen.getByRole("status").textContent).toBe("You blocked ada.");
      expect(router.refresh).toHaveBeenCalled();
    });

    it("moves focus into the confirm, and back to the menu button when you keep", async () => {
      render(<FriendButton username="ada" initial="friends" returnTo="/u/ada" />);

      await choose("Remove friend");
      await act(async () => {
        await new Promise((r) => requestAnimationFrame(r));
      });
      expect(document.activeElement?.textContent).toBe("Keep");
      await click("Keep");

      expect(document.activeElement?.getAttribute("aria-label")).toBe("More for ada");
    });

    it("says what failed, keeps the confirm open and focuses the message", async () => {
      api.mockRejectedValueOnce(new Error("Friend not found"));
      render(<FriendButton username="ada" initial="friends" returnTo="/u/ada" />);

      await choose("Remove friend");
      await click("Remove friend");
      await act(async () => {
        await new Promise((r) => requestAnimationFrame(r));
      });

      const alert = screen.getByRole("alert");
      expect(alert.textContent).toBe("Couldn't remove ada: Friend not found");
      expect(document.activeElement).toBe(alert);
      expect(screen.getByRole("group", { name: "Confirm for ada" })).toBeDefined();
      expect(router.refresh).not.toHaveBeenCalled();
    });

    it("says the block didn't take when the friendship had already ended", async () => {
      api.mockResolvedValueOnce({ blocked: false });
      render(<FriendButton username="ada" initial="friends" returnTo="/u/ada" />);

      await choose("Block");
      await click("Block");
      await act(async () => {
        await new Promise((r) => requestAnimationFrame(r));
      });

      expect(screen.getByRole("alert").textContent).toBe(
        "Couldn't block ada: there's no longer a friendship between you.",
      );
      expect(screen.queryByText(/You blocked ada/)).toBeNull();
    });

    it("keeps everything as it was when you choose Keep, or press Escape", async () => {
      render(<FriendButton username="ada" initial="friends" returnTo="/u/ada" />);

      await choose("Block");
      await click("Keep");
      expect(screen.queryByText(/You stop being friends/)).toBeNull();

      await choose("Remove friend");
      await act(async () => {
        fireEvent.keyDown(screen.getByRole("group", { name: "Confirm for ada" }), {
          key: "Escape",
        });
      });
      expect(screen.queryByText(/They aren't told/)).toBeNull();
      expect(api).not.toHaveBeenCalled();
    });

    it("offers no Add friend afterwards when they can't be asked, and stays put", async () => {
      api.mockResolvedValueOnce(undefined);
      render(<FriendButton username="ada" initial="friends" returnTo="/u/ada" askable={false} />);

      await choose("Remove friend");
      await click("Remove friend");

      expect(screen.queryByRole("button", { name: "Add friend" })).toBeNull();
      expect(screen.getAllByText("You're no longer friends with ada.")).toHaveLength(2);
      expect(router.refresh).not.toHaveBeenCalled();
    });
  });

  it("points to the Friends page when you've blocked them", () => {
    render(<FriendButton username="ada" initial="blocked" returnTo="/u/ada" />);

    expect(
      screen.getByRole("link", { name: "Unblock on your Friends page" }).getAttribute("href"),
    ).toBe("/friends");
  });

  it("moves focus to the button that replaced the one you pressed, and says what changed", async () => {
    api.mockResolvedValueOnce({ status: "pending" });
    render(<FriendButton username="ada" initial="none" returnTo="/u/ada" />);

    await click("Add friend");

    expect(document.activeElement).toBe(
      screen.getByRole("button", { name: "Cancel your request to ada" }),
    );
    expect(screen.getByRole("status").textContent).toBe("Request sent to ada.");
  });

  it("moves focus to the More menu once you're friends", async () => {
    api.mockResolvedValueOnce(undefined);
    render(<FriendButton username="ada" initial="incoming" returnTo="/u/ada" />);

    await click("Accept ada");

    expect(document.activeElement?.getAttribute("aria-label")).toBe("More for ada");
    expect(screen.getByRole("status").textContent).toBe("You and ada are friends.");
  });

  it("tells the page each time where you stand changes", async () => {
    api.mockResolvedValueOnce({ status: "friends" });
    const onChange = vi.fn();
    render(<FriendButton username="ada" initial="none" returnTo="/u/ada" onChange={onChange} />);

    await click("Add friend");

    expect(onChange).toHaveBeenCalledWith("friends");
  });

  it("shows nothing on your own page", () => {
    const { container } = render(<FriendButton username="ada" initial="self" returnTo="/u/ada" />);

    expect(container.textContent).toBe("");
  });

  it("says why when it fails, and stays as it was", async () => {
    api.mockRejectedValueOnce(new Error("You can send 20 friend requests a day."));
    render(<FriendButton username="ada" initial="none" returnTo="/u/ada" />);

    await click("Add friend");

    expect(screen.getByRole("alert").textContent).toBe("You can send 20 friend requests a day.");
    expect(screen.getByRole("button", { name: "Add friend" })).toBeDefined();
  });
});
