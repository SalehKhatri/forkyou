// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DisplayNameField } from "./display-name-field";

const api = vi.hoisted(() => vi.fn());
vi.mock("@/lib/api.client", () => ({ api }));
const router = vi.hoisted(() => ({ refresh: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));

afterEach(() => {
  cleanup();
  api.mockReset();
});

const field = () => screen.getByRole("textbox", { name: "Display name" }) as HTMLInputElement;
const save = () => screen.getByRole("button", { name: "Save name" }) as HTMLButtonElement;

describe("DisplayNameField", () => {
  it("saves a tidied name, and only once it changed", async () => {
    render(<DisplayNameField initial="Ada" username="ada" />);
    expect(save().disabled).toBe(true);

    fireEvent.change(field(), { target: { value: " Ada   L " } });
    await act(() => fireEvent.click(save()));

    expect(api).toHaveBeenCalledWith("/v1/me/settings", {
      method: "PATCH",
      body: JSON.stringify({ displayName: "Ada L" }),
    });
    expect(field().value).toBe("Ada L");
    expect(screen.getByRole("status").textContent).toBe("Saved.");
    expect(router.refresh).toHaveBeenCalled();
  });

  it("clears the name when emptied", async () => {
    render(<DisplayNameField initial="Ada" username="ada" />);

    fireEvent.change(field(), { target: { value: "" } });
    await act(() => fireEvent.click(save()));

    expect(api).toHaveBeenCalledWith("/v1/me/settings", {
      method: "PATCH",
      body: JSON.stringify({ displayName: null }),
    });
    expect(screen.getByRole("status").textContent).toBe("Cleared.");
  });

  it("refuses a name the rules don't allow, before asking the API", () => {
    render(<DisplayNameField initial={null} username="ada" />);

    fireEvent.change(field(), { target: { value: "-dash first" } });

    expect(field().getAttribute("aria-invalid")).toBe("true");
    expect(save().disabled).toBe(true);
  });

  it("shows the API's refusal", async () => {
    api.mockRejectedValue(new Error("A name can't be a link"));
    render(<DisplayNameField initial={null} username="ada" />);

    fireEvent.change(field(), { target: { value: "Ada" } });
    await act(() => fireEvent.click(save()));

    expect(screen.getByText("A name can't be a link")).toBeTruthy();
  });
});
