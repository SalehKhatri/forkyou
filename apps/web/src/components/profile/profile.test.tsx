// @vitest-environment jsdom
import {
  BADGE_IDS,
  BADGES as BADGES_CATALOGUE,
  type MeBadgesResponse,
  type StatsResponse,
} from "@forkyou/shared";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Profile } from "./profile";

const { api } = vi.hoisted(() => ({ api: vi.fn() }));
vi.mock("@/lib/api.client", () => ({ api }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => "/dashboard",
}));

const H = 3600;

function stats(range: StatsResponse["range"], seconds: number): StatsResponse {
  return {
    range,
    totalSeconds: seconds * 2,
    days: [
      { day: "2026-11-19", seconds },
      { day: "2026-11-20", seconds },
    ],
    languages: [{ language: "typescript", seconds: seconds * 2 }],
    projects: [{ project: "forkyou", seconds: seconds * 2 }],
    heatmap: Array.from({ length: 7 }, () => Array<number>(24).fill(0)),
    streak: { current: 2, longest: 5 },
    highlights: {
      activeDays: 2,
      dailyAverageSeconds: seconds,
      bestDay: { day: "2026-11-19", seconds },
    },
    editors: [{ editor: "vscode", seconds: seconds * 2 }],
    lines: { added: 1840, removed: 620 },
  };
}

function withoutStreak({ streak, ...rest }: StatsResponse) {
  return rest;
}

const ME = {
  username: "ada",
  name: null,
  displayName: null,
  avatarUrl: null,
  createdAt: "2026-11-02T09:00:00.000Z",
  leaderboardHidden: false,
  showMomentBadges: false,
  presenceLanguage: null,
  row: { style: "plain" as const, title: null, pinnedBadges: [] },
};
/** Seedling earned and not celebrated yet; 2 of 3 days towards Spark. */
const BADGES: MeBadgesResponse = {
  earned: [{ badge: "seedling", tier: 1, earnedAt: "2026-11-20T10:00:00.000Z", seen: false }],
  progress: BADGE_IDS.map((badge) => ({
    badge,
    value: badge === "spark" ? 2 : 0,
    next: badge === "seedling" ? null : (BADGES_CATALOGUE[badge].tiers[0] ?? null),
  })),
};

const RANK = { rank: 12, ahead: { username: "tove", gapSeconds: H + 18 * 60 }, movement: null };

beforeEach(() => {
  window.matchMedia = vi
    .fn()
    .mockReturnValue({ matches: true }) as unknown as typeof window.matchMedia;
  api.mockReset();
  api.mockImplementation((path: string) => {
    if (path === "/v1/me/badges") return Promise.resolve(BADGES);
    if (path === "/v1/me/badges/seen") return Promise.resolve(undefined);
    const answer = path.includes("range=30d") ? stats("30d", 3 * H) : stats("7d", H);
    // As the API does: streak=false leaves the streak out.
    return Promise.resolve(path.includes("streak=false") ? withoutStreak(answer) : answer);
  });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("Profile badges", () => {
  it("shows every badge, with progress and the one closest to next", async () => {
    render(<Profile me={ME} rank={RANK} entry={null} board={[]} friends={null} />);

    const shelf = await screen.findByRole("list", { name: "Your badges" });
    expect(within(shelf).getAllByRole("listitem")).toHaveLength(20);
    expect(within(shelf).getByRole("img", { name: "Seedling, earned: 1 hour" })).toBeDefined();
    expect(
      within(shelf).getByRole("img", { name: "Spark, not earned yet, 2 of 3 days" }),
    ).toBeDefined();
    expect(screen.getByText("1 of 20 earned")).toBeDefined();
    expect(screen.getByText("Next: Spark")).toBeDefined();
  });

  it("celebrates a new badge once, and marks it seen", async () => {
    render(<Profile me={ME} rank={RANK} entry={null} board={[]} friends={null} />);

    expect(await screen.findByText("You earned Seedling!")).toBeDefined();
    expect(api).toHaveBeenCalledWith("/v1/me/badges/seen", {
      method: "POST",
      body: JSON.stringify({ tiers: [{ badge: "seedling", tier: 1 }] }),
    });
  });

  it("nudges you to share a streak badge earned since your last visit", async () => {
    window.localStorage.clear();
    const kindling: MeBadgesResponse = {
      ...BADGES,
      earned: [{ badge: "kindling", tier: 1, earnedAt: "2026-11-20T10:00:00.000Z", seen: false }],
    };
    api.mockImplementation((path: string) =>
      Promise.resolve(
        path === "/v1/me/badges"
          ? kindling
          : path === "/v1/me/badges/seen"
            ? undefined
            : stats("7d", H),
      ),
    );
    render(<Profile me={ME} rank={RANK} entry={null} board={[]} friends={null} />);

    expect(await screen.findByText("Kindling, and 2 days in a row.")).toBeDefined();
    expect(screen.getByRole("button", { name: "Share it" })).toBeDefined();
  });

  it("says when the badges didn't load, and still shows the stats", async () => {
    api.mockImplementation((path: string) =>
      path === "/v1/me/badges"
        ? Promise.reject(new Error("The API is unreachable."))
        : Promise.resolve(stats("7d", H)),
    );
    render(<Profile me={ME} rank={RANK} entry={null} board={[]} friends={null} />);

    expect(
      await screen.findByText("Your badges didn't load: The API is unreachable."),
    ).toBeDefined();
    expect(await screen.findByText("Coded on all 2 days.")).toBeDefined();
  });
});

describe("Profile", () => {
  it("shows who you are straight away, and your stats once loaded", async () => {
    render(<Profile me={ME} rank={RANK} entry={null} board={[]} friends={null} />);

    expect(screen.getByRole("heading", { level: 1, name: "ada" })).toBeDefined();
    expect(screen.getByText("#12 this week")).toBeDefined();
    expect(screen.getByText("Coding since 2 Nov 2026")).toBeDefined();

    expect(await screen.findByText("Coded on all 2 days.")).toBeDefined();
    expect(screen.getByText("1h 18m behind #11.")).toBeDefined();
    expect(
      screen.getByText("2 days in a row, ada! 4 more and you beat your record."),
    ).toBeDefined();
    expect(screen.getByRole("region", { name: "Day by day" })).toBeDefined();
    expect(screen.getByText("+1,840")).toBeDefined();
  });

  /** Puts the range bar's bottom edge `bottom` px from the window's top, then scrolls. */
  function scrollBarTo(bar: Element, bottom: number) {
    bar.getBoundingClientRect = () => ({ bottom }) as DOMRect;
    act(() => {
      window.dispatchEvent(new Event("scroll"));
    });
  }

  it("floats the same range tabs at the bottom once they scroll off the top", async () => {
    // Runs the frame at once; 0 so the component, which stores the id after, sees none pending.
    vi.stubGlobal("requestAnimationFrame", (run: FrameRequestCallback) => {
      run(0);
      return 0;
    });
    render(<Profile me={ME} rank={RANK} entry={null} board={[]} friends={null} />);
    await screen.findByText("Coded on all 2 days.");
    const bar = screen.getByRole("tablist", { name: "Range" }).closest("[data-range-bar]");
    if (!bar) throw new Error("no range bar");

    scrollBarTo(bar, 300);
    expect(bar.hasAttribute("data-floating")).toBe(false);
    scrollBarTo(bar, -10);
    expect(bar.hasAttribute("data-floating")).toBe(true);
    // The same tabs, still working while they float.
    fireEvent.mouseDown(screen.getByRole("tab", { name: "30 days" }));
    expect(screen.getByRole("tab", { name: "30 days" }).getAttribute("aria-selected")).toBe("true");

    // Back in place, it sinks away before it drops back into the page, even if you keep going.
    window.matchMedia = vi
      .fn()
      .mockReturnValue({ matches: false }) as unknown as typeof window.matchMedia;
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    scrollBarTo(bar, 300);
    scrollBarTo(bar, 500);
    expect(bar.hasAttribute("data-leaving")).toBe(true);
    act(() => vi.advanceTimersByTime(200));
    expect(bar.hasAttribute("data-floating")).toBe(false);

    // Under reduced motion it drops back at once.
    window.matchMedia = vi
      .fn()
      .mockReturnValue({ matches: true }) as unknown as typeof window.matchMedia;
    scrollBarTo(bar, -10);
    scrollBarTo(bar, 300);
    expect(bar.hasAttribute("data-floating")).toBe(false);
  });

  it("floats the tabs after a jump straight past them, like End or Back restoring the scroll", async () => {
    // Runs the frame at once; 0 so the component, which stores the id after, sees none pending.
    vi.stubGlobal("requestAnimationFrame", (run: FrameRequestCallback) => {
      run(0);
      return 0;
    });
    render(<Profile me={ME} rank={RANK} entry={null} board={[]} friends={null} />);
    const bar = screen.getByRole("tablist", { name: "Range" }).closest("[data-range-bar]");
    if (!bar) throw new Error("no range bar");

    // Below the window, then above it, with no frame where it was on screen.
    scrollBarTo(bar, 1200);
    expect(bar.hasAttribute("data-floating")).toBe(false);
    scrollBarTo(bar, -3000);

    expect(bar.hasAttribute("data-floating")).toBe(true);
  });

  it("puts the badges after the charts, so the range sits right above what it changes", async () => {
    render(<Profile me={ME} rank={RANK} entry={null} board={[]} friends={null} />);
    await screen.findByText("Coded on all 2 days.");

    const dayByDay = screen.getByRole("region", { name: "Day by day" });
    const badges = screen.getByRole("heading", { name: "Badges" });

    expect(
      dayByDay.compareDocumentPosition(badges) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it("asks for the stats in the browser's time zone", async () => {
    render(<Profile me={ME} rank={RANK} entry={null} board={[]} friends={null} />);
    await screen.findByText("Coded on all 2 days.");

    const tz = encodeURIComponent(Intl.DateTimeFormat().resolvedOptions().timeZone);
    expect(api).toHaveBeenCalledWith(`/v1/me/stats?range=7d&tz=${tz}`);
  });

  it("loads another range from the tabs, and keeps the ones it has", async () => {
    render(<Profile me={ME} rank={RANK} entry={null} board={[]} friends={null} />);
    await screen.findByText("Coded on all 2 days.");

    fireEvent.mouseDown(screen.getByRole("tab", { name: "30 days" }), { button: 0 });

    expect(await screen.findByText("Last 30 days")).toBeDefined();
    await waitFor(() => expect(screen.getAllByText("6h 0m").length).toBeGreaterThan(0));

    fireEvent.mouseDown(screen.getByRole("tab", { name: "7 days" }), { button: 0 });

    expect(await screen.findByText("Last 7 days")).toBeDefined();
    const statsCalls = api.mock.calls.filter(([path]) => String(path).startsWith("/v1/me/stats"));
    expect(statsCalls).toHaveLength(2);
  });

  it("asks for the all-time streak once, and keeps showing it on other ranges", async () => {
    render(<Profile me={ME} rank={RANK} entry={null} board={[]} friends={null} />);
    await screen.findByText("Coded on all 2 days.");

    fireEvent.mouseDown(screen.getByRole("tab", { name: "30 days" }), { button: 0 });
    await waitFor(() => expect(screen.getAllByText("6h 0m").length).toBeGreaterThan(0));

    const tz = encodeURIComponent(Intl.DateTimeFormat().resolvedOptions().timeZone);
    expect(api).toHaveBeenCalledWith(`/v1/me/stats?range=30d&tz=${tz}&streak=false`);
    // The streak tile and the streak card.
    expect(screen.getAllByText("2 days")).toHaveLength(2);
  });

  it("asks for the streak again when you switch tabs before the first answer arrives", async () => {
    const week = new Promise<never>(() => {});
    api.mockImplementation((path: string) => {
      if (path === "/v1/me/badges") return Promise.resolve(BADGES);
      return path.includes("range=7d") ? week : Promise.resolve(stats("30d", 3 * H));
    });
    render(<Profile me={ME} rank={RANK} entry={null} board={[]} friends={null} />);

    fireEvent.mouseDown(screen.getByRole("tab", { name: "30 days" }), { button: 0 });
    await waitFor(() => expect(screen.getAllByText("6h 0m").length).toBeGreaterThan(0));

    const tz = encodeURIComponent(Intl.DateTimeFormat().resolvedOptions().timeZone);
    expect(api).toHaveBeenCalledWith(`/v1/me/stats?range=30d&tz=${tz}`);
    expect(screen.getAllByText("2 days")).toHaveLength(2);
  });

  it("checks the year for a longest day without asking for the streak again", async () => {
    const bestToday = stats("7d", H);
    bestToday.highlights.bestDay = { day: "2026-11-20", seconds: H };
    api.mockImplementation((path: string) => {
      if (path === "/v1/me/badges") return Promise.resolve(BADGES);
      if (path.includes("range=365d")) return Promise.resolve(withoutStreak(stats("365d", H)));
      return Promise.resolve(bestToday);
    });
    render(<Profile me={ME} rank={RANK} entry={null} board={[]} friends={null} />);
    await screen.findByText("Coded on all 2 days.");

    const tz = encodeURIComponent(Intl.DateTimeFormat().resolvedOptions().timeZone);
    await waitFor(() =>
      expect(api).toHaveBeenCalledWith(`/v1/me/stats?range=365d&tz=${tz}&streak=false`),
    );
  });

  it("draws your week from the server at once, without asking the browser for it", async () => {
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    render(
      <Profile
        me={ME}
        rank={RANK}
        entry={null}
        board={[]}
        friends={null}
        firstWeek={{ timeZone: zone, stats: stats("7d", H) }}
      />,
    );

    expect(screen.getByText("Coded on all 2 days.")).toBeDefined();
    expect(screen.getAllByText("2 days")).toHaveLength(2);
    await waitFor(() => expect(api).toHaveBeenCalledWith("/v1/me/badges"));
    expect(api.mock.calls.filter(([path]) => String(path).startsWith("/v1/me/stats"))).toEqual([]);
  });

  it("keeps the server's streak, so a later range skips it", async () => {
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    render(
      <Profile
        me={ME}
        rank={RANK}
        entry={null}
        board={[]}
        friends={null}
        firstWeek={{ timeZone: zone, stats: stats("7d", H) }}
      />,
    );

    fireEvent.mouseDown(screen.getByRole("tab", { name: "30 days" }), { button: 0 });
    await waitFor(() => expect(screen.getAllByText("6h 0m").length).toBeGreaterThan(0));

    expect(api).toHaveBeenCalledWith(
      `/v1/me/stats?range=30d&tz=${encodeURIComponent(zone)}&streak=false`,
    );
  });

  it("keeps the saved zone's week on screen until the browser's own replaces it", async () => {
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    const elsewhere = zone === "Pacific/Kiritimati" ? "Pacific/Pago_Pago" : "Pacific/Kiritimati";
    let answer: (s: StatsResponse) => void = () => {};
    api.mockImplementation((path: string) => {
      if (path === "/v1/me/badges") return Promise.resolve(BADGES);
      if (!path.startsWith("/v1/me/stats")) return Promise.resolve(undefined);
      return new Promise((resolve) => {
        answer = resolve;
      });
    });
    render(
      <Profile
        me={ME}
        rank={RANK}
        entry={null}
        board={[]}
        friends={null}
        firstWeek={{ timeZone: elsewhere, stats: stats("7d", 9 * H) }}
      />,
    );

    await waitFor(() =>
      expect(api).toHaveBeenCalledWith(`/v1/me/stats?range=7d&tz=${encodeURIComponent(zone)}`),
    );
    // Still the saved zone's week (18 hours), not skeletons, while the browser asks.
    expect(screen.getAllByText("18h 0m").length).toBeGreaterThan(0);

    await act(async () => answer(stats("7d", H)));

    expect(screen.queryAllByText("18h 0m")).toHaveLength(0);
    expect(screen.getAllByText("2h 0m").length).toBeGreaterThan(0);
  });

  it("renders the same on the server and in the browser, whatever the browser's zone", async () => {
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});
    const page = (
      <Profile
        me={ME}
        rank={RANK}
        entry={null}
        board={[]}
        friends={null}
        firstWeek={{ timeZone: "Pacific/Kiritimati", stats: stats("7d", H) }}
      />
    );
    const container = document.createElement("div");
    container.innerHTML = renderToString(page);
    document.body.append(container);

    await act(async () => {
      hydrateRoot(container, page);
    });

    expect(errors).not.toHaveBeenCalled();
    errors.mockRestore();
    container.remove();
  });

  it("counts your friends in the header, and leaves them out if they didn't load", () => {
    const friends = {
      friends: [{ username: "ken", avatarUrl: null, since: "2026-12-01T12:00:00.000Z" }],
      incoming: [],
      outgoing: [],
      blocked: [],
      link: null,
    };
    const { rerender } = render(
      <Profile me={ME} rank={RANK} entry={null} board={[]} friends={friends} />,
    );
    expect(screen.getByRole("link", { name: "1 friend" }).getAttribute("href")).toBe("/friends");

    rerender(<Profile me={ME} rank={RANK} entry={null} board={[]} friends={null} />);
    expect(screen.queryByRole("link", { name: /^\d+ friends?/ })).toBeNull();
  });

  it("says when you're not on the board", async () => {
    render(<Profile me={ME} rank={null} entry={null} board={[]} friends={null} />);

    expect(await screen.findByText("Not in the top 100 yet.")).toBeDefined();
    expect(screen.queryByText(/^#\d+ this week$/)).toBeNull();
  });

  it("says when the stats didn't load", async () => {
    api.mockRejectedValue(new Error("The API is unreachable."));
    render(<Profile me={ME} rank={RANK} entry={null} board={[]} friends={null} />);

    expect(
      await screen.findByText("Your stats didn't load: The API is unreachable."),
    ).toBeDefined();
  });
});
