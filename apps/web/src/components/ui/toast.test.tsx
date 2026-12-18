// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { InToastArea, Toast, ToastArea } from "./toast";

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("Toast", () => {
  it("is announced politely, as a status", () => {
    render(<Toast onDismiss={() => {}}>Saved.</Toast>);

    expect(screen.getByRole("status").textContent).toContain("Saved.");
  });

  it("leaves by itself after its duration", () => {
    const onDismiss = vi.fn();
    render(
      <Toast onDismiss={onDismiss} durationMs={5000}>
        Saved.
      </Toast>,
    );

    act(() => vi.advanceTimersByTime(4999));
    expect(onDismiss).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(1));
    expect(onDismiss).toHaveBeenCalledOnce();
  });

  it("stays while the pointer is on it", () => {
    const onDismiss = vi.fn();
    render(
      <Toast onDismiss={onDismiss} durationMs={5000}>
        Saved.
      </Toast>,
    );

    fireEvent.pointerEnter(screen.getByRole("status"));
    act(() => vi.advanceTimersByTime(10_000));

    expect(onDismiss).not.toHaveBeenCalled();
  });

  it("can be dismissed with its button", () => {
    const onDismiss = vi.fn();
    render(<Toast onDismiss={onDismiss}>Saved.</Toast>);

    fireEvent.click(screen.getByRole("button", { name: "Dismiss" }));

    expect(onDismiss).toHaveBeenCalledOnce();
  });
});

describe("InToastArea", () => {
  it("puts toasts in the page's one area, so two at once stack", () => {
    const { container } = render(<ToastArea />);
    const area = container.querySelector("#toasts") as HTMLElement;
    render(
      <>
        <InToastArea>
          <Toast onDismiss={() => {}}>You earned Spark!</Toast>
        </InToastArea>
        <InToastArea>
          <Toast onDismiss={() => {}}>ada accepted your friend request.</Toast>
        </InToastArea>
      </>,
    );

    expect(Array.from(area.querySelectorAll("[role=status]"), (t) => t.textContent)).toEqual([
      expect.stringContaining("You earned Spark!"),
      expect.stringContaining("ada accepted your friend request."),
    ]);
  });

  it("draws its own place at the bottom when the page has no area", () => {
    render(
      <InToastArea>
        <Toast onDismiss={() => {}}>Saved.</Toast>
      </InToastArea>,
    );

    expect(screen.getByRole("status").closest(".fixed")).not.toBeNull();
  });
});
