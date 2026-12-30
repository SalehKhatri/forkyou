import type { MeResponse } from "@forkyou/shared";
import { afterEach, describe, expect, it, vi } from "vitest";

const server = vi.hoisted(() => ({
  getMe: vi.fn(),
  getReviewQueue: vi.fn(),
  getAuditPage: vi.fn(),
  getHiddenAccounts: vi.fn(),
  getRecentStaffUsers: vi.fn(),
  getStaffMembers: vi.fn(),
  getStaffOverview: vi.fn(),
  getStaffUser: vi.fn(),
}));
vi.mock("@/lib/api.server", () => server);
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
  redirect: (to: string) => {
    throw new Error(`NEXT_REDIRECT ${to}`);
  },
}));

const { default: StaffPage } = await import("./page");
const page = () => StaffPage({ searchParams: Promise.resolve({}) });

afterEach(() => server.getMe.mockReset());

describe("/admin before the welcome step", () => {
  it("is still the ordinary 404 for someone who isn't staff, so it never advertises itself", async () => {
    server.getMe.mockResolvedValue({ staffRole: null, welcomed: false } as MeResponse);

    await expect(page()).rejects.toThrow("NEXT_NOT_FOUND");
  });

  it("sends staff to the welcome step first", async () => {
    server.getMe.mockResolvedValue({ staffRole: "admin", welcomed: false } as MeResponse);

    await expect(page()).rejects.toThrow("NEXT_REDIRECT /welcome");
  });
});
