// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { FriendButton } from "./friend-button";

const api = vi.hoisted(() => vi.fn());
vi.mock("@/lib/api.client", () => ({ api }));

afterEach(() => {
  cleanup();
  api.mockReset();
});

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

  it("asks through the friend link when it has one, which reaches a switched-off profile", async () => {
    api.mockResolvedValueOnce({ status: "pending" });
    render(<FriendButton username="ada" initial="none" token={"t".repeat(43)} returnTo="/f/x" />);

    await click("Add friend");

    expect(api).toHaveBeenCalledWith("/v1/friends/requests", {
      method: "POST",
      body: JSON.stringify({ token: "t".repeat(43) }),
    });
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

  it("points to Settings when you've blocked them", () => {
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

  it("keeps focus in place when nothing is left to press", async () => {
    api.mockResolvedValueOnce(undefined);
    render(<FriendButton username="ada" initial="incoming" returnTo="/u/ada" />);

    await click("Accept ada");

    expect(document.activeElement?.textContent).toBe("Friends");
    expect(screen.getByRole("status").textContent).toBe("You and ada are friends.");
  });

  it("tells the page each time where you stand changes", async () => {
    api.mockResolvedValueOnce({ status: "friends" });
    const onChange = vi.fn();
    render(<FriendButton username="ada" initial="none" returnTo="/f/x" onChange={onChange} />);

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
