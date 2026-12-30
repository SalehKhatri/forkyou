// @vitest-environment jsdom
import type { LeaderboardEntry, MeResponse } from "@forkyou/shared";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PrivacySettings } from "./privacy-settings";

const api = vi.hoisted(() => vi.fn());
vi.mock("@/lib/api.client", () => ({ api }));

const ME: MeResponse = {
  id: "00000000-0000-4000-8000-000000000001",
  username: "ada",
  name: "Ada",
  displayName: null,
  welcomed: true,
  avatarUrl: null,
  showPresence: true,
  showLanguage: true,
  leaderboardHidden: false,
  leaderboardHiddenReason: null,
  staffRole: null,
  showMomentBadges: false,
  profilePublic: true,
  presenceLanguage: null,
  timeZone: null,
  row: { style: "plain", title: null, pinnedBadges: [] },
  createdAt: "2026-03-01T00:00:00.000Z",
};

const ENTRY: LeaderboardEntry = {
  rank: 4,
  username: "ada",
  avatarUrl: null,
  totalSeconds: 18 * 3600 + 2 * 60,
  topLanguage: "rust",
  online: false,
  style: "plain",
  title: null,
  badges: [],
};

/** The "Coding right now" line in the preview, or null when it isn't shown. */
const codingNowLine = () => screen.queryByText("In “Coding right now”")?.nextElementSibling ?? null;

afterEach(() => {
  cleanup();
  api.mockReset();
});

const online = () => screen.getByRole("switch", { name: "Show when I'm online" });
const language = () => screen.getByRole("switch", { name: "Show what I'm coding in" });

describe("PrivacySettings", () => {
  it("previews your row with your display name beside your username", () => {
    render(<PrivacySettings me={{ ...ME, displayName: "Ada Lovelace" }} entry={ENTRY} />);

    expect(screen.getByText("Ada Lovelace", { selector: "bdi" })).toBeDefined();
    expect(screen.getByText("@ada")).toBeDefined();
  });

  it("saves a switch as soon as it's flipped", async () => {
    api.mockResolvedValueOnce(undefined);
    render(<PrivacySettings me={ME} entry={ENTRY} />);

    await act(async () => {
      fireEvent.click(language());
    });

    expect(api).toHaveBeenCalledWith("/v1/me/settings", {
      method: "PATCH",
      body: JSON.stringify({ showLanguage: false }),
    });
    expect(language().getAttribute("aria-checked")).toBe("false");
  });

  it("keeps moment badges private until you switch them on", async () => {
    api.mockResolvedValueOnce(undefined);
    render(<PrivacySettings me={ME} entry={ENTRY} />);
    const moments = screen.getByRole("switch", { name: "Show my moment badges" });
    expect(moments.getAttribute("aria-checked")).toBe("false");

    await act(async () => {
      fireEvent.click(moments);
    });

    expect(api).toHaveBeenCalledWith("/v1/me/settings", {
      method: "PATCH",
      body: JSON.stringify({ showMomentBadges: true }),
    });
    expect(moments.getAttribute("aria-checked")).toBe("true");
  });

  it("previews what hiding moment badges does to your row", async () => {
    api.mockResolvedValueOnce(undefined);
    const me: MeResponse = {
      ...ME,
      showMomentBadges: true,
      row: { style: "night", title: "night-owl", pinnedBadges: ["night-owl"] },
    };
    const badges = {
      earned: [{ badge: "night-owl" as const, tier: 1, earnedAt: ME.createdAt, seen: true }],
      progress: [],
    };
    const { container } = render(<PrivacySettings me={me} entry={ENTRY} badges={badges} />);
    const previewStyle = () => container.querySelector("[data-style]")?.getAttribute("data-style");
    expect(previewStyle()).toBe("night");

    await act(async () => {
      fireEvent.click(screen.getByRole("switch", { name: "Show my moment badges" }));
    });

    expect(previewStyle()).toBe("plain");
    expect(screen.queryByText("Night owl")).toBeNull();
  });

  it("turns the language switch off and disables it when you hide your online status", async () => {
    api.mockResolvedValueOnce(undefined);
    render(<PrivacySettings me={ME} entry={ENTRY} />);

    await act(async () => {
      fireEvent.click(online());
    });

    expect(language().getAttribute("aria-checked")).toBe("false");
    expect(language().hasAttribute("disabled")).toBe(true);
    expect(screen.queryByRole("img", { name: "Coding now" })).toBeNull();
    expect(codingNowLine()).toBeNull();
  });

  it("shows the language your editor last reported, even off this week's board", () => {
    const { container } = render(
      <PrivacySettings me={{ ...ME, presenceLanguage: "typescript" }} entry={null} />,
    );

    expect(codingNowLine()?.textContent).toContain("TypeScript");
    expect(container.querySelector("[data-style]")?.textContent).toContain("TypeScript");
  });

  it("previews your real board row, with the dot, and your language while coding", () => {
    render(<PrivacySettings me={ME} entry={ENTRY} />);

    const row = document.querySelector("[class*='led-matrix']") as HTMLElement;
    expect(row.textContent).toContain("Rank 04");
    expect(row.textContent).toContain("18h 2m");
    expect(within(row).getByRole("img", { name: "Coding now" })).toBeDefined();
    expect(codingNowLine()?.textContent).toContain("Rust");
  });

  it("keeps your top language on the board but not while coding when only the dot is on", () => {
    render(<PrivacySettings me={{ ...ME, showLanguage: false }} entry={ENTRY} />);

    const row = document.querySelector("[class*='led-matrix']") as HTMLElement;
    expect(row.textContent).toContain("Rust");
    expect(codingNowLine()?.textContent).toContain("ada");
    expect(codingNowLine()?.textContent).not.toContain("Rust");
  });

  it("leaves out the dot and the coding line when you hide your online status", () => {
    render(<PrivacySettings me={{ ...ME, showPresence: false }} entry={ENTRY} />);

    expect(screen.queryByRole("img", { name: "Coding now" })).toBeNull();
    expect(codingNowLine()).toBeNull();
  });

  it("shows no rank or time, never made-up ones, when you're not on the board", () => {
    render(<PrivacySettings me={ME} entry={null} />);

    const row = document.querySelector("[class*='led-matrix']") as HTMLElement;
    expect(row.textContent).toContain("ada");
    expect(row.textContent).not.toContain("Rank");
    expect(row.textContent).not.toMatch(/\d+m/);
  });

  it("puts the switch back and says why when saving fails", async () => {
    api.mockRejectedValueOnce(new Error("Your session has expired. Sign in again."));
    render(<PrivacySettings me={ME} entry={ENTRY} />);

    await act(async () => {
      fireEvent.click(online());
    });

    expect(online().getAttribute("aria-checked")).toBe("true");
    expect(screen.getByRole("alert").textContent).toContain(
      "Your session has expired. Sign in again.",
    );
  });
  it("saves the public profile switch and shows its address as private while it's off", async () => {
    api.mockResolvedValueOnce(undefined);
    render(<PrivacySettings me={ME} entry={ENTRY} />);
    const profile = screen.getByRole("switch", { name: "Public profile" });
    expect(profile.getAttribute("aria-checked")).toBe("true");
    // The address to share, on this site (jsdom's is localhost:3000).
    expect(screen.getByRole("link", { name: "localhost:3000/u/ada" }).getAttribute("href")).toBe(
      "/u/ada",
    );

    await act(async () => {
      fireEvent.click(profile);
    });

    expect(api).toHaveBeenCalledWith("/v1/me/settings", {
      method: "PATCH",
      body: JSON.stringify({ profilePublic: false }),
    });
    expect(profile.getAttribute("aria-checked")).toBe("false");
    // Off, friends still see it and everyone else its private page: the address works.
    expect(screen.getByRole("link", { name: "localhost:3000/u/ada" }).getAttribute("href")).toBe(
      "/u/ada",
    );
    expect(screen.getByText("Private")).toBeDefined();
    expect(screen.queryByText("Public")).toBeNull();
    expect(screen.queryByText("404 not found")).toBeNull();
  });

  it("starts with the public profile off for someone who switched it off", () => {
    render(<PrivacySettings me={{ ...ME, profilePublic: false }} entry={ENTRY} />);

    expect(
      screen.getByRole("switch", { name: "Public profile" }).getAttribute("aria-checked"),
    ).toBe("false");
    expect(screen.getByText("Private")).toBeDefined();
  });

  it("shows the profile answering 404 while staff hide you, whatever the switch says", () => {
    render(<PrivacySettings me={{ ...ME, leaderboardHidden: true }} entry={null} />);

    expect(
      screen.getByRole("switch", { name: "Public profile" }).getAttribute("aria-checked"),
    ).toBe("true");
    expect(screen.queryByRole("link", { name: "localhost:3000/u/ada" })).toBeNull();
    expect(screen.getByText("404 not found")).toBeDefined();
  });

  it("turns the public profile back on if saving fails", async () => {
    api.mockRejectedValueOnce(new Error("Couldn't save"));
    render(<PrivacySettings me={ME} entry={ENTRY} />);
    const profile = screen.getByRole("switch", { name: "Public profile" });

    await act(async () => {
      fireEvent.click(profile);
    });

    expect(profile.getAttribute("aria-checked")).toBe("true");
    expect(screen.getByRole("alert").textContent).toBe("Couldn't save");
  });

  it("never makes the preview row a link, even with a profile", () => {
    render(<PrivacySettings me={ME} entry={{ ...ENTRY, hasProfile: true }} />);

    expect(screen.getAllByRole("link").map((l) => l.textContent)).toEqual(["localhost:3000/u/ada"]);
  });
});
