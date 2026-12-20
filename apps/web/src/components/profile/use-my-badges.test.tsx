// @vitest-environment jsdom
import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { markHydrated, resetPageReady } from "@/lib/page-ready";
import { useMyBadges } from "./use-my-badges";

const api = vi.hoisted(() => vi.fn());
vi.mock("@/lib/api.client", () => ({ api }));

const ready = () => document.documentElement.dataset.ready;
/** Lets the hook's request settle. */
const settle = () => act(() => new Promise((resolve) => setTimeout(resolve, 0)));

beforeEach(() => {
  resetPageReady();
  markHydrated();
});
afterEach(() => {
  cleanup();
  api.mockReset();
});

describe("useMyBadges and the page's ready marker", () => {
  it("holds it until your badges are in", async () => {
    api.mockResolvedValue({ earned: [], progress: [] });
    renderHook(() => useMyBadges());
    expect(ready()).toBeUndefined();

    await settle();

    expect(ready()).toBe("true");
  });

  it("lets go when loading them fails", async () => {
    api.mockRejectedValue(new Error("Couldn't load your badges"));
    const { result } = renderHook(() => useMyBadges());

    await settle();

    expect(result.current.error).toBe("Couldn't load your badges");
    expect(ready()).toBe("true");
  });

  it("lets go when the page leaves before they arrive", () => {
    api.mockReturnValue(new Promise(() => {}));
    const { unmount } = renderHook(() => useMyBadges());

    unmount();

    expect(ready()).toBe("true");
  });
});
