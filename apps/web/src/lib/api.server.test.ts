import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({ cookies: async () => ({ toString: () => "" }) }));

const { getPublicProfile } = await import("./api.server");

afterEach(() => {
  vi.unstubAllGlobals();
});

function stubFetch(status: number, body: unknown) {
  const fetch = vi.fn(async () => new Response(JSON.stringify(body), { status }));
  vi.stubGlobal("fetch", fetch);
  return fetch;
}

describe("getPublicProfile", () => {
  // Next's data cache keeps serving its last good copy when a revalidation answers 404, so a
  // profile switched off would stay up. The API caches it for 30 s already (ADR 0012).
  it("never keeps a copy in Next's cache, so switching a profile off takes it down", async () => {
    const fetch = stubFetch(200, { username: "ada" });

    await getPublicProfile("ada");

    expect(fetch).toHaveBeenCalledWith("http://localhost:4000/v1/users/ada", {
      cache: "no-store",
    });
  });

  it("is null for a 404 and for a name too long to be a username", async () => {
    stubFetch(404, { error: { code: "not_found", message: "User not found" } });
    expect(await getPublicProfile("nobody")).toBeNull();

    stubFetch(400, { error: { code: "invalid_request", message: "Too long" } });
    expect(await getPublicProfile("x".repeat(40))).toBeNull();
  });

  it("escapes the name in the path", async () => {
    const fetch = stubFetch(404, {});

    await getPublicProfile("a/b?c");

    expect(fetch).toHaveBeenCalledWith("http://localhost:4000/v1/users/a%2Fb%3Fc", {
      cache: "no-store",
    });
  });

  it("throws on any other failure, so the page shows its error rather than a 404", async () => {
    stubFetch(500, {});

    await expect(getPublicProfile("ada")).rejects.toThrow("public profile: 500");
  });
});
