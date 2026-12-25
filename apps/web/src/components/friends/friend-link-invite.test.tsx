// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FriendLinkInvite } from "./friend-link-invite";

vi.mock("@/lib/api.client", () => ({ api: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));

beforeEach(() => {
  window.matchMedia = vi
    .fn()
    .mockReturnValue({ matches: true }) as unknown as typeof window.matchMedia;
});
afterEach(cleanup);

describe("FriendLinkInvite", () => {
  it("tells someone the owner blocked that they were, with nothing to press (ADR 0028)", () => {
    const owner = { username: "ada", avatarUrl: null, status: "blocked_you" as const };
    render(<FriendLinkInvite owner={owner} token={"t".repeat(43)} />);

    expect(screen.getByText("ada has blocked you.")).toBeDefined();
    expect(screen.queryByRole("button")).toBeNull();
  });
});
