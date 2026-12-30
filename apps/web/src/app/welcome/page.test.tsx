// @vitest-environment jsdom
import type { MeResponse } from "@forkyou/shared";
import { afterEach, describe, expect, it, vi } from "vitest";

const server = vi.hoisted(() => ({ getMe: vi.fn(), getApiKeys: vi.fn() }));
vi.mock("@/lib/api.server", () => server);
vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw new Error(`NEXT_REDIRECT ${to}`);
  },
}));

const { default: WelcomePage } = await import("./page");

const page = (next?: string) => WelcomePage({ searchParams: Promise.resolve({ next }) });
type FormProps = { back: string; hasKey: boolean; askHeardFrom: boolean };
const formProps = async (next?: string) =>
  ((await page(next)).props.children as React.ReactElement<FormProps>[])[1]?.props;

afterEach(() => {
  server.getMe.mockReset();
  server.getApiKeys.mockReset();
  vi.useRealTimers();
});

describe("/welcome", () => {
  it("sends a signed-out visitor to sign in, passing on where they were headed", async () => {
    server.getMe.mockResolvedValue(null);

    await expect(page("/settings")).rejects.toThrow("NEXT_REDIRECT /login?next=%2Fsettings");
  });

  it("goes straight on once the step is done, only to pages sign-in allows", async () => {
    server.getMe.mockResolvedValue({ welcomed: true } as MeResponse);

    await expect(page("/settings")).rejects.toThrow("NEXT_REDIRECT /settings");
    await expect(page("https://evil.example")).rejects.toThrow("NEXT_REDIRECT /leaderboard");
  });

  it("asks where you heard only in an account's first day", async () => {
    vi.useFakeTimers({ now: new Date("2026-12-29T12:00:00.000Z"), toFake: ["Date"] });
    server.getApiKeys.mockResolvedValue([]);
    server.getMe.mockResolvedValue({
      welcomed: false,
      createdAt: "2026-12-29T09:00:00.000Z",
    } as MeResponse);

    expect(await formProps("/friends")).toMatchObject({
      back: "/friends",
      hasKey: false,
      askHeardFrom: true,
    });

    server.getMe.mockResolvedValue({
      welcomed: false,
      createdAt: "2026-03-01T00:00:00.000Z",
    } as MeResponse);
    expect(await formProps()).toMatchObject({ back: "/leaderboard", askHeardFrom: false });
  });
});
