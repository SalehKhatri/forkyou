// @vitest-environment jsdom
import type { FriendNotifications } from "@forkyou/shared";
import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { announceFriendsChanged, type FriendEventHandlers } from "@/lib/friend-events";
import { markHydrated, resetPageReady } from "@/lib/page-ready";
import { useFriendNotifications } from "./use-friend-notifications";

const api = vi.hoisted(() => vi.fn());
vi.mock("@/lib/api.client", () => ({ api }));
// One router for every render, as Next's is: a new one each time would re-run the hook's effect.
const router = vi.hoisted(() => ({ refresh: vi.fn() }));
const refresh = router.refresh;
vi.mock("next/navigation", () => ({ useRouter: () => router }));
const stream = vi.hoisted(() => ({ handlers: null as FriendEventHandlers | null, stop: vi.fn() }));
vi.mock("@/lib/friend-events", async (actual) => ({
  ...(await actual<typeof import("@/lib/friend-events")>()),
  watchFriendEvents: (handlers: FriendEventHandlers) => {
    stream.handlers = handlers;
    return stream.stop;
  },
}));

afterEach(() => {
  cleanup();
  api.mockReset();
  refresh.mockReset();
  stream.stop.mockReset();
  stream.handlers = null;
});

/** Answers each catch-up with the next of `answers`, and anything else (marking seen) with nothing. */
function serve(...answers: FriendNotifications[]) {
  api.mockImplementation(async (path: string) =>
    path === "/v1/friends/notifications" ? answers.shift() : undefined,
  );
}
/** Runs `fn`, then lets every promise it started settle (catch-ups run in turn, so it's a chain). */
const settle = (fn: () => void) =>
  act(async () => {
    fn();
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
const ready = () => settle(() => stream.handlers?.onReady());
const event = (
  type: "friend_request" | "friend_accepted",
  username: string,
  avatarUrl: string | null = null,
) => settle(() => stream.handlers?.onEvent(type, { username, avatarUrl }));
const ada = { username: "ada", avatarUrl: "https://avatars.githubusercontent.com/u/1" };

describe("useFriendNotifications", () => {
  it("holds the page's ready marker until the first catch-up is in", async () => {
    resetPageReady();
    serve({ incoming: 1, accepted: [] });
    renderHook(() => useFriendNotifications());
    markHydrated();
    expect(document.documentElement.dataset.ready).toBeUndefined();

    await ready();

    expect(document.documentElement.dataset.ready).toBe("true");
  });

  it("lets go of the marker when the catch-up fails", async () => {
    resetPageReady();
    api.mockRejectedValue(new Error("offline"));
    renderHook(() => useFriendNotifications());
    markHydrated();

    await ready();

    expect(document.documentElement.dataset.ready).toBe("true");
  });

  it("lets go of the marker when it unmounts before the stream is ready", () => {
    resetPageReady();
    const { unmount } = renderHook(() => useFriendNotifications());
    markHydrated();

    unmount();

    expect(document.documentElement.dataset.ready).toBe("true");
  });

  it("catches up when the stream is ready: the count, and a toast for acceptances", async () => {
    serve({ incoming: 2, accepted: [ada, { username: "linus", avatarUrl: null }] });
    const { result } = renderHook(() => useFriendNotifications());

    await ready();

    expect(result.current.incoming).toBe(2);
    expect(result.current.toast).toEqual({
      key: "accepted:ada,linus",
      text: "ada and 1 other accepted your friend requests.",
      ...ada,
    });
    expect(api).toHaveBeenLastCalledWith("/v1/friends/notifications/seen", {
      method: "POST",
      body: JSON.stringify({ usernames: ["ada", "linus"] }),
    });
  });

  it("toasts a request as it arrives, updates the count and refreshes the page", async () => {
    serve({ incoming: 0, accepted: [] }, { incoming: 1, accepted: [] });
    const { result } = renderHook(() => useFriendNotifications());
    await ready();

    await event("friend_request", "linus", "https://avatars.githubusercontent.com/u/2");

    expect(result.current.toast).toMatchObject({
      text: "linus sent you a friend request.",
      username: "linus",
      avatarUrl: "https://avatars.githubusercontent.com/u/2",
    });
    expect(result.current.incoming).toBe(1);
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it("runs catch-ups one at a time, each after the last marked its acceptances seen", async () => {
    let seen = false;
    api.mockImplementation(async (path: string) => {
      if (path === "/v1/friends/notifications/seen") {
        seen = true;
        return undefined;
      }
      return { incoming: 0, accepted: seen ? [] : [ada] };
    });
    const { result } = renderHook(() => useFriendNotifications());

    await settle(() => {
      stream.handlers?.onReady();
      stream.handlers?.onEvent("friend_accepted", ada);
    });
    act(() => result.current.dismiss());

    expect(result.current.toast).toBeNull();
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it("shows toasts one at a time, in order", async () => {
    serve({ incoming: 0, accepted: [ada] }, { incoming: 1, accepted: [] });
    const { result } = renderHook(() => useFriendNotifications());
    await ready();
    await event("friend_request", "linus");

    expect(result.current.toast?.text).toBe("ada accepted your friend request.");
    act(() => result.current.dismiss());
    expect(result.current.toast?.text).toBe("linus sent you a friend request.");
  });

  it("catches up when you change your friends on this page, so the count follows", async () => {
    serve({ incoming: 1, accepted: [] }, { incoming: 0, accepted: [] });
    const { result } = renderHook(() => useFriendNotifications());
    await ready();
    expect(result.current.incoming).toBe(1);

    await settle(announceFriendsChanged);

    expect(result.current.incoming).toBe(0);
  });

  it("shows a second acceptance from the same person, once the first is marked seen", async () => {
    serve({ incoming: 0, accepted: [ada] }, { incoming: 0, accepted: [ada] });
    const { result } = renderHook(() => useFriendNotifications());
    await ready();
    act(() => result.current.dismiss());

    await event("friend_accepted", "ada");

    expect(result.current.toast?.text).toBe("ada accepted your friend request.");
  });

  it("keeps quiet when the catch-up fails", async () => {
    api.mockRejectedValueOnce(new Error("Request failed (500)"));
    const { result } = renderHook(() => useFriendNotifications());

    await ready();

    expect(result.current.incoming).toBe(0);
    expect(result.current.toast).toBeNull();
  });

  it("closes the stream when the header goes away", () => {
    const { unmount } = renderHook(() => useFriendNotifications());

    unmount();

    expect(stream.stop).toHaveBeenCalledTimes(1);
  });
});
