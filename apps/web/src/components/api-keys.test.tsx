// @vitest-environment jsdom
import type { ApiKey } from "@forkyou/shared";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiKeys } from "./api-keys";

const api = vi.hoisted(() => vi.fn());
vi.mock("@/lib/api.client", () => ({ api }));

const NOW = "2026-12-03T12:00:00.000Z";
const WORK: ApiKey = {
  id: "k1",
  name: "Work laptop",
  prefix: "fy_9c2e",
  lastUsedAt: "2026-12-03T11:56:00.000Z",
  createdAt: "2026-03-12T09:00:00.000Z",
};

beforeEach(() => {
  window.matchMedia = vi
    .fn()
    .mockReturnValue({ matches: true }) as unknown as typeof window.matchMedia;
});

afterEach(() => {
  cleanup();
  api.mockReset();
});

describe("ApiKeys", () => {
  it("lists keys with their prefix, when they were last used and when they were made", () => {
    render(<ApiKeys initial={[WORK]} now={NOW} />);

    expect(screen.getByText("fy_9c2e…")).toBeDefined();
    expect(screen.getByText(/Used 4 minutes ago · created 12 Mar 2026/)).toBeDefined();
    expect(screen.getByText("(1)")).toBeDefined();
  });

  it("shows a new key once, with a copy button, and adds it to the list", async () => {
    api.mockResolvedValueOnce({
      id: "k2",
      name: "Studio PC",
      prefix: "fy_7b3a",
      lastUsedAt: null,
      createdAt: NOW,
      key: "fy_7b3a_secret",
    });
    render(<ApiKeys initial={[WORK]} now={NOW} />);

    fireEvent.change(screen.getByRole("textbox", { name: "Name a new key" }), {
      target: { value: "Studio PC" },
    });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Create key" }));
    });

    expect(api).toHaveBeenCalledWith("/v1/keys", {
      method: "POST",
      body: JSON.stringify({ name: "Studio PC" }),
    });
    expect(screen.getByText("Copy your key now. You won't see it again.")).toBeDefined();
    expect(screen.getByText("fy_7b3a_secret")).toBeDefined();
    expect(screen.getByText(/Not used yet/)).toBeDefined();
    expect(screen.getByText("(2)")).toBeDefined();

    fireEvent.click(screen.getByRole("button", { name: "Done" }));

    expect(screen.queryByText("fy_7b3a_secret")).toBeNull();
  });

  it("names an unnamed key 'My editor'", async () => {
    api.mockResolvedValueOnce({ ...WORK, id: "k3", name: "My editor", key: "fy_x" });
    render(<ApiKeys initial={[]} now={NOW} />);

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Create key" }));
    });

    expect(api).toHaveBeenCalledWith("/v1/keys", {
      method: "POST",
      body: JSON.stringify({ name: "My editor" }),
    });
  });

  it("copies the new key to the clipboard", async () => {
    const writeText = vi.fn(async () => {});
    Object.assign(navigator, { clipboard: { writeText } });
    api.mockResolvedValueOnce({ ...WORK, id: "k2", key: "fy_7b3a_secret" });
    render(<ApiKeys initial={[]} now={NOW} />);
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Create key" }));
    });

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Copy key" }));
    });

    expect(writeText).toHaveBeenCalledWith("fy_7b3a_secret");
    expect(screen.getByRole("button", { name: "Copied" })).toBeDefined();
  });

  it("asks before revoking, and only revokes after the confirmation", async () => {
    api.mockResolvedValueOnce(undefined);
    render(<ApiKeys initial={[WORK]} now={NOW} />);

    fireEvent.click(screen.getByRole("button", { name: "Revoke Work laptop" }));

    expect(api).not.toHaveBeenCalled();
    expect(screen.getByText(/stops uploading until you give it a new key/)).toBeDefined();

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Revoke key" }));
    });

    expect(api).toHaveBeenCalledWith("/v1/keys/k1", { method: "DELETE" });
    expect(screen.queryByText("Work laptop")).toBeNull();
    expect(screen.getByText("(0)")).toBeDefined();
  });

  it("keeps the key when you cancel the revoke", () => {
    render(<ApiKeys initial={[WORK]} now={NOW} />);

    fireEvent.click(screen.getByRole("button", { name: "Revoke Work laptop" }));
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));

    expect(api).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Revoke Work laptop" })).toBeDefined();
  });

  it("shows the API's message when something fails", async () => {
    api.mockRejectedValueOnce(new Error("You can have at most 20 API keys."));
    render(<ApiKeys initial={[WORK]} now={NOW} />);

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Create key" }));
    });

    expect(screen.getByRole("alert").textContent).toContain("You can have at most 20 API keys.");
  });

  it("has Ember say something about your actual keys", () => {
    render(<ApiKeys initial={[WORK]} now={NOW} />);

    expect(screen.getByText("Work laptop uploaded 4 minutes ago.")).toBeDefined();
  });
});
