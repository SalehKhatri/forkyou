// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EMBER_THINK_MS, type EmberLine } from "@/lib/ember";
import { Ember } from "./ember";

const LINES: EmberLine[] = [
  { mood: "focus", text: "1h 18m to pass tove." },
  { mood: "happy", text: "You're 38m ahead of ken." },
];

function reducedMotion(on: boolean) {
  window.matchMedia = vi
    .fn()
    .mockReturnValue({ matches: on }) as unknown as typeof window.matchMedia;
}

beforeEach(() => {
  vi.useFakeTimers();
  reducedMotion(false);
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("Ember", () => {
  it("says her first line straight away", () => {
    render(<Ember lines={LINES} label="Ask Ember about your rank" />);

    expect(screen.getByText("1h 18m to pass tove.")).toBeDefined();
  });

  it("thinks, then says the next line when clicked", () => {
    render(<Ember lines={LINES} label="Ask Ember about your rank" />);

    fireEvent.click(screen.getByRole("button", { name: "Ask Ember about your rank" }));

    expect(screen.getByText("…")).toBeDefined();
    expect(screen.queryByText("You're 38m ahead of ken.")).toBeNull();

    act(() => vi.advanceTimersByTime(EMBER_THINK_MS));

    expect(screen.getByText("You're 38m ahead of ken.")).toBeDefined();
    expect(screen.queryByText("…")).toBeNull();
  });

  it("wraps back to her first line after the last", () => {
    render(<Ember lines={LINES} label="Ask Ember" />);
    const ember = screen.getByRole("button", { name: "Ask Ember" });

    fireEvent.click(ember);
    act(() => vi.advanceTimersByTime(EMBER_THINK_MS));
    fireEvent.click(ember);
    act(() => vi.advanceTimersByTime(EMBER_THINK_MS));

    expect(screen.getByText("1h 18m to pass tove.")).toBeDefined();
  });

  it("changes the line at once, without thinking, under reduced motion", () => {
    reducedMotion(true);
    render(<Ember lines={LINES} label="Ask Ember" />);

    fireEvent.click(screen.getByRole("button", { name: "Ask Ember" }));

    expect(screen.getByText("You're 38m ahead of ken.")).toBeDefined();
    expect(screen.queryByText("…")).toBeNull();
  });

  it("announces her line through a polite live region", () => {
    render(<Ember lines={LINES} label="Ask Ember" />);

    expect(screen.getByText("1h 18m to pass tove.").getAttribute("aria-live")).toBe("polite");
  });

  it("isn't a button when she has only one line", () => {
    render(<Ember lines={[LINES[0] as EmberLine]} label="Ask Ember" />);

    expect(screen.queryByRole("button")).toBeNull();
    expect(screen.getByText("1h 18m to pass tove.")).toBeDefined();
  });

  it("shows the artwork for the current line's mood", () => {
    const { container } = render(<Ember lines={LINES} label="Ask Ember" />);

    expect(container.querySelector("img")?.getAttribute("src")).toBe("/brand/ember-focus.svg");
  });

  it("renders nothing without lines", () => {
    const { container } = render(<Ember lines={[]} label="Ask Ember" />);

    expect(container.innerHTML).toBe("");
  });
});

describe("Ember's bubble", () => {
  it("follows the theme by default, and is light on request for dark panels", () => {
    const { rerender } = render(<Ember lines={LINES} label="Ask Ember" />);
    const bubble = () => screen.getByText("1h 18m to pass tove.").closest("p");

    expect(bubble()?.className).toContain("bg-fg");

    rerender(<Ember lines={LINES} label="Ask Ember" bubble="light" />);

    expect(bubble()?.className).toContain("bg-led-fg");
  });
});
