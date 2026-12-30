import type { MeResponse } from "@forkyou/shared";
import { afterEach, describe, expect, it, vi } from "vitest";

const server = vi.hoisted(() => ({ getMe: vi.fn() }));
vi.mock("./api.server", () => server);
vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw new Error(`NEXT_REDIRECT ${to}`);
  },
}));

const { requireMe } = await import("./require-me");

afterEach(() => server.getMe.mockReset());

describe("requireMe", () => {
  it("sends a signed-out visitor to sign in, and back afterwards", async () => {
    server.getMe.mockResolvedValue(null);

    await expect(requireMe("/settings")).rejects.toThrow("NEXT_REDIRECT /login?next=/settings");
  });

  it("sends an account to the welcome step until it's done, and back afterwards", async () => {
    server.getMe.mockResolvedValue({ welcomed: false } as MeResponse);

    await expect(requireMe("/settings")).rejects.toThrow("NEXT_REDIRECT /welcome?next=%2Fsettings");
  });

  it("returns you once the step is done", async () => {
    const me = { username: "ada", welcomed: true } as MeResponse;
    server.getMe.mockResolvedValue(me);

    expect(await requireMe("/settings")).toBe(me);
  });
});
