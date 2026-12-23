import { describe, expect, it } from "vitest";
import { meResponseSchema } from "./me.js";

describe("meResponseSchema", () => {
  const me = {
    id: "8f9a3c1e-2b4d-4e6f-8a1b-3c5d7e9f0a2b",
    username: "ada",
    name: null,
    avatarUrl: null,
    showPresence: true,
    showLanguage: true,
    createdAt: "2026-11-16T10:00:00.000Z",
  };

  it("accepts responses from servers that predate the moderation fields", () => {
    expect(meResponseSchema.parse(me)).toMatchObject({
      leaderboardHidden: false,
      leaderboardHiddenReason: null,
    });
  });

  it("treats a missing staffRole as not staff, for servers that predate staff roles", () => {
    expect(meResponseSchema.parse(me).staffRole).toBeNull();
  });

  it("rejects an unknown staff role", () => {
    expect(meResponseSchema.safeParse({ ...me, staffRole: "owner" }).success).toBe(false);
  });

  it("keeps leaderboardHidden when the server sends it", () => {
    expect(meResponseSchema.parse({ ...me, leaderboardHidden: true }).leaderboardHidden).toBe(true);
  });
});
