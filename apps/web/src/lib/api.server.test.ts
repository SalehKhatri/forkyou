import { afterEach, describe, expect, it, vi } from "vitest";

const jar = vi.hoisted(() => ({ cookie: "" }));
vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({
  cookies: async () => ({
    toString: () => jar.cookie,
    has: (name: string) => jar.cookie.split("; ").some((c) => c.startsWith(`${name}=`)),
  }),
}));

const { getFriendsBoard, getLeaderboard, getPublicProfile, hasSessionCookie } = await import(
  "./api.server"
);

afterEach(() => {
  vi.unstubAllGlobals();
  jar.cookie = "";
});

function stubFetch(status: number, body: unknown) {
  const fetch = vi.fn(async () => new Response(JSON.stringify(body), { status }));
  vi.stubGlobal("fetch", fetch);
  return fetch;
}

describe("getLeaderboard", () => {
  // The API keeps the board for 30 s and clears it when a row is saved or staff hide someone; a
  // second copy in Next's cache would keep showing the old board after either (#171).
  it("never keeps a copy in Next's cache, so a saved row or a staff hide shows on the next view", async () => {
    const fetch = stubFetch(200, { range: "week", entries: [] });

    await getLeaderboard("week");

    expect(fetch).toHaveBeenCalledWith("http://localhost:4000/v1/leaderboard?range=week", {
      cache: "no-store",
    });
  });
});

describe("getPublicProfile", () => {
  // Next's data cache keeps serving its last good copy when a revalidation answers 404, so a
  // profile switched off would stay up. The API caches it for 30 s already (ADR 0012).
  it("never keeps a copy in Next's cache, so switching a profile off takes it down", async () => {
    const fetch = stubFetch(200, { username: "ada" });

    await getPublicProfile("ada");

    expect(fetch).toHaveBeenCalledWith("http://localhost:4000/v1/users/ada", {
      headers: {},
      cache: "no-store",
    });
  });

  it("sends the visitor's cookie, so a friend sees a switched-off profile (ADR 0017)", async () => {
    jar.cookie = "fy_session=abc";
    const fetch = stubFetch(200, { username: "ada" });

    await getPublicProfile("ada");

    expect(fetch).toHaveBeenCalledWith("http://localhost:4000/v1/users/ada", {
      headers: { cookie: "fy_session=abc" },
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
      headers: {},
      cache: "no-store",
    });
  });

  it("throws on any other failure, so the page shows its error rather than a 404", async () => {
    stubFetch(500, {});

    await expect(getPublicProfile("ada")).rejects.toThrow("public profile: 500");
  });
});

describe("hasSessionCookie", () => {
  it("sees the session cookie under its development and production names", async () => {
    jar.cookie = "theme=dark; fy_session=abc";
    const dev = await hasSessionCookie();
    jar.cookie = "__Host-fy_session=abc";
    const prod = await hasSessionCookie();
    jar.cookie = "theme=dark";
    const none = await hasSessionCookie();

    expect([dev, prod, none]).toEqual([true, true, false]);
  });
});

describe("getFriendsBoard", () => {
  it("is null when the API can't be reached, so the page says it couldn't load", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new TypeError("fetch failed");
      }),
    );

    expect(await getFriendsBoard("day")).toBeNull();
  });
});
