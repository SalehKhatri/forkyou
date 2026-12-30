// @vitest-environment jsdom
import type { MeResponse } from "@forkyou/shared";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { WelcomeForm } from "./welcome-form";

const api = vi.hoisted(() => vi.fn());
vi.mock("@/lib/api.client", () => ({ api }));
const router = vi.hoisted(() => ({ push: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));

const ME: MeResponse = {
  id: "00000000-0000-4000-8000-000000000001",
  username: "ada",
  name: "Ada Lovelace",
  displayName: null,
  welcomed: false,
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
  createdAt: "2026-12-29T10:00:00.000Z",
};

function show(props: Partial<Parameters<typeof WelcomeForm>[0]> = {}) {
  render(<WelcomeForm me={ME} back="/u/ada" hasKey={false} askHeardFrom {...props} />);
}

/** The calls after the one that saves your time zone, as [path, body]. */
const writes = () =>
  api.mock.calls
    .filter(([path]) => !String(path).startsWith("/v1/me/stats"))
    .map(([path, init]) => [path, init?.body ? JSON.parse(init.body) : undefined]);

const nameField = () => screen.getByRole("textbox", { name: "Display name" });

beforeEach(() => {
  api.mockResolvedValue(undefined);
});
afterEach(() => {
  cleanup();
  api.mockReset();
  router.push.mockReset();
});

describe("WelcomeForm", () => {
  it("saves your device's time zone with the profile's request as soon as it opens", () => {
    show();

    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    expect(api).toHaveBeenCalledWith(
      `/v1/me/stats?range=7d&tz=${encodeURIComponent(zone)}&streak=false`,
    );
    expect(screen.getByText(zone.replaceAll("_", " ").replaceAll("/", " / "))).toBeTruthy();
  });

  it("prefills GitHub's name and previews it beside the username", () => {
    show();

    expect((nameField() as HTMLInputElement).value).toBe("Ada Lovelace");
    const shown = screen.getByText("Ada Lovelace", { selector: "bdi" });
    expect(shown.parentElement?.textContent).toBe("Ada Lovelace, @ada");
  });

  it("starts from the username when GitHub's name breaks the rules, so it never opens on an error", () => {
    show({ me: { ...ME, name: "Ada | dev" } });

    expect((nameField() as HTMLInputElement).value).toBe("ada");
    expect(nameField().getAttribute("aria-invalid")).toBeNull();
  });

  it("marks a picked answer with more than the focus ring", () => {
    show();
    const reddit = screen.getByRole("button", { name: "Reddit" });

    fireEvent.click(reddit);

    expect(reddit.getAttribute("aria-pressed")).toBe("true");
    expect(reddit.className).toContain("bg-accent-soft!");
  });

  it("says why Save is off while the name is refused", () => {
    show();
    fireEvent.change(nameField(), { target: { value: "www.example.com" } });

    expect(screen.getByText("Fix your name above, or clear it, to save.")).toBeTruthy();
  });

  it("saves the name, changed switches and your answer, then sets up the editor", async () => {
    show();
    fireEvent.change(nameField(), { target: { value: "  Ada   L  " } });
    fireEvent.click(screen.getByRole("checkbox", { name: "Public profile" }));
    fireEvent.click(screen.getByRole("button", { name: "Reddit" }));

    await act(() => fireEvent.click(screen.getByRole("button", { name: "Save and continue" })));

    expect(writes()).toEqual([
      ["/v1/me/settings", { displayName: "Ada L", profilePublic: false }],
      ["/v1/me/welcome", { heardFrom: "reddit" }],
    ]);
    expect(router.push).toHaveBeenCalledWith("/settings#editor");
  });

  it("Skip saves nothing, not even a picked answer, and goes where you were headed", async () => {
    show({ hasKey: true });
    fireEvent.change(nameField(), { target: { value: "Someone" } });
    fireEvent.click(screen.getByRole("button", { name: "GitHub" }));

    await act(() => fireEvent.click(screen.getByRole("button", { name: "Skip" })));

    expect(writes()).toEqual([["/v1/me/welcome", {}]]);
    expect(router.push).toHaveBeenCalledWith("/u/ada");
  });

  it("an empty name saves none, and an answer tapped twice is taken back", async () => {
    show();
    fireEvent.change(nameField(), { target: { value: "   " } });
    const friend = screen.getByRole("button", { name: "A friend" });
    fireEvent.click(friend);
    fireEvent.click(friend);
    expect(friend.getAttribute("aria-pressed")).toBe("false");

    await act(() => fireEvent.click(screen.getByRole("button", { name: "Save and continue" })));

    expect(writes()).toEqual([["/v1/me/welcome", {}]]);
  });

  it("won't save a name the rules refuse, and says why", () => {
    show();
    fireEvent.change(nameField(), { target: { value: "www.example.com" } });

    expect(screen.getByText("A name can't be a link")).toBeTruthy();
    expect(
      (screen.getByRole("button", { name: "Save and continue" }) as HTMLButtonElement).disabled,
    ).toBe(true);
  });

  it("asks where you heard only when told to", () => {
    show({ askHeardFrom: false });

    expect(screen.queryByText("Where did you hear about ForkYou?")).toBeNull();
  });

  it("skips the editor setup when you code somewhere ForkYou doesn't run yet", async () => {
    show();
    fireEvent.click(screen.getByRole("button", { name: "Something else" }));

    await act(() => fireEvent.click(screen.getByRole("button", { name: "Skip" })));

    expect(router.push).toHaveBeenCalledWith("/u/ada");
  });

  it("stays put and says what went wrong when saving fails", async () => {
    api.mockImplementation(async (path: string) => {
      if (path === "/v1/me/welcome") throw new Error("Something broke");
    });
    show();

    await act(() => fireEvent.click(screen.getByRole("button", { name: "Skip" })));

    expect(screen.getByRole("alert").textContent).toContain("Something broke");
    expect(router.push).not.toHaveBeenCalled();
  });
});
