// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { lastAccount, rememberAccount } from "@/lib/last-account";
import { YourData } from "./your-data";

const api = vi.hoisted(() => vi.fn());
vi.mock("@/lib/api.client", () => ({ api }));

afterEach(() => {
  cleanup();
  api.mockReset();
});

const confirmField = () => screen.getByRole("textbox", { name: "Type ada to confirm" });
const deleteButton = () => screen.getByRole("button", { name: "Delete my account" });

describe("YourData", () => {
  it("links to the export, which the API sends as a file", () => {
    render(<YourData username="ada" />);

    expect(screen.getByRole("link", { name: "Download my data" }).getAttribute("href")).toBe(
      "/api/v1/me/export",
    );
  });

  it("only lets you delete after typing your username exactly", () => {
    render(<YourData username="ada" />);

    expect(deleteButton().hasAttribute("disabled")).toBe(true);
    fireEvent.change(confirmField(), { target: { value: "Ada" } });
    expect(deleteButton().hasAttribute("disabled")).toBe(true);
    fireEvent.change(confirmField(), { target: { value: "ada" } });
    expect(deleteButton().hasAttribute("disabled")).toBe(false);
  });

  it("sends the typed username to the API to delete the account", async () => {
    api.mockReturnValueOnce(new Promise(() => {}));
    render(<YourData username="ada" />);
    fireEvent.change(confirmField(), { target: { value: "ada" } });

    await act(async () => {
      fireEvent.click(deleteButton());
    });

    expect(api).toHaveBeenCalledWith("/v1/me", {
      method: "DELETE",
      body: JSON.stringify({ confirm: "ada" }),
    });
    expect(deleteButton().getAttribute("aria-busy")).toBe("true");
  });

  it("forgets the sign-in page's last-account hint once the account is gone", async () => {
    rememberAccount({ username: "ada", avatarUrl: null });
    api.mockResolvedValueOnce(undefined);
    const assign = vi.fn();
    const real = window.location;
    Object.defineProperty(window, "location", { value: { assign }, configurable: true });
    try {
      render(<YourData username="ada" />);
      fireEvent.change(confirmField(), { target: { value: "ada" } });

      await act(async () => {
        fireEvent.click(deleteButton());
      });

      expect(assign).toHaveBeenCalledWith("/");
      expect(lastAccount()).toBeNull();
    } finally {
      Object.defineProperty(window, "location", { value: real, configurable: true });
    }
  });

  it("shows the API's message when deleting fails", async () => {
    api.mockRejectedValueOnce(new Error("Type your username to confirm."));
    render(<YourData username="ada" />);
    fireEvent.change(confirmField(), { target: { value: "ada" } });

    await act(async () => {
      fireEvent.click(deleteButton());
    });

    expect(screen.getByRole("alert").textContent).toContain("Type your username to confirm.");
    expect(deleteButton().hasAttribute("aria-busy")).toBe(false);
  });
});
