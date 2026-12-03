// @vitest-environment jsdom
import type { MeResponse } from "@forkyou/shared";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PrivacySettings } from "./privacy-settings";

const api = vi.hoisted(() => vi.fn());
vi.mock("@/lib/api.client", () => ({ api }));

const ME: MeResponse = {
  id: "00000000-0000-4000-8000-000000000001",
  username: "ada",
  name: "Ada",
  avatarUrl: null,
  showPresence: true,
  showLanguage: true,
  leaderboardHidden: false,
  leaderboardHiddenReason: null,
  staffRole: null,
  createdAt: "2026-03-01T00:00:00.000Z",
};

afterEach(() => {
  cleanup();
  api.mockReset();
});

const online = () => screen.getByRole("switch", { name: "Show when I'm online" });
const language = () => screen.getByRole("switch", { name: "Show what I'm coding in" });

describe("PrivacySettings", () => {
  it("saves a switch as soon as it's flipped", async () => {
    api.mockResolvedValueOnce(undefined);
    render(<PrivacySettings me={ME} />);

    await act(async () => {
      fireEvent.click(language());
    });

    expect(api).toHaveBeenCalledWith("/v1/me/settings", {
      method: "PATCH",
      body: JSON.stringify({ showLanguage: false }),
    });
    expect(language().getAttribute("aria-checked")).toBe("false");
  });

  it("turns the language switch off and disables it when you hide your online status", async () => {
    api.mockResolvedValueOnce(undefined);
    render(<PrivacySettings me={ME} />);

    await act(async () => {
      fireEvent.click(online());
    });

    expect(language().getAttribute("aria-checked")).toBe("false");
    expect(language().hasAttribute("disabled")).toBe(true);
    expect(screen.queryByRole("img", { name: "Coding now" })).toBeNull();
    expect(screen.queryByRole("img", { name: "TypeScript" })).toBeNull();
  });

  it("previews your name, the online dot and a language when both switches are on", () => {
    render(<PrivacySettings me={ME} />);

    expect(screen.getByText("ada")).toBeDefined();
    expect(screen.getByRole("img", { name: "Coding now" })).toBeDefined();
    expect(screen.getByRole("img", { name: "TypeScript" })).toBeDefined();
  });

  it("previews the online dot without a language when only that switch is on", () => {
    render(<PrivacySettings me={{ ...ME, showLanguage: false }} />);

    expect(screen.getByRole("img", { name: "Coding now" })).toBeDefined();
    expect(screen.queryByRole("img", { name: "TypeScript" })).toBeNull();
  });

  it("puts the switch back and says why when saving fails", async () => {
    api.mockRejectedValueOnce(new Error("Your session has expired. Sign in again."));
    render(<PrivacySettings me={ME} />);

    await act(async () => {
      fireEvent.click(online());
    });

    expect(online().getAttribute("aria-checked")).toBe("true");
    expect(screen.getByRole("alert").textContent).toContain(
      "Your session has expired. Sign in again.",
    );
  });
});
