// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DEMO_IDLE_MS, SAMPLE_CODE } from "@/lib/demo-session";
import { TypingDemo } from "./typing-demo";

beforeEach(() => {
  vi.useFakeTimers();
  window.matchMedia = vi
    .fn()
    .mockReturnValue({ matches: true }) as unknown as typeof window.matchMedia;
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const editor = () => screen.getByRole("textbox", { name: "Edit this file to try ForkYou" });

describe("TypingDemo", () => {
  it("waits for you to type, with today's time in the status bar", () => {
    render(<TypingDemo />);

    expect(screen.getByText("Waiting for you to type")).toBeDefined();
    expect(screen.getByText("2h 14m")).toBeDefined();
  });

  it("opens a session when you type, and uploads it after a quiet spell", () => {
    render(<TypingDemo />);

    act(() => {
      fireEvent.change(editor(), { target: { value: `${SAMPLE_CODE}const x = 1;` } });
    });
    expect(screen.getByText("Session open")).toBeDefined();
    expect(screen.getByText("2h 14m")).toBeDefined();

    act(() => {
      vi.advanceTimersByTime(DEMO_IDLE_MS + 500);
    });

    expect(screen.getByText("Uploaded 1 session")).toBeDefined();
    expect(screen.getByText(/closed the session at your last keystroke/)).toBeDefined();
  });

  it("shows what the session sends, from the shared schema's fields", () => {
    render(<TypingDemo />);

    const panel = screen.getByLabelText("What ForkYou sees");
    for (const field of [
      "id",
      "startedAt",
      "durationSeconds",
      "language",
      "project",
      "editor",
      "linesAdded",
      "linesRemoved",
    ]) {
      expect(panel.textContent).toContain(`"${field}"`);
    }
  });

  it("opens with the sample file, which you can change anywhere", () => {
    render(<TypingDemo />);

    expect((editor() as HTMLTextAreaElement).value).toBe(SAMPLE_CODE);

    act(() => {
      fireEvent.change(editor(), {
        target: { value: SAMPLE_CODE.replace("streak = 0", "streak = 1") },
      });
    });

    expect(screen.getByText("Session open")).toBeDefined();
  });

  it("follows the cursor in the status bar", () => {
    render(<TypingDemo />);

    act(() => {
      fireEvent.change(editor(), { target: { value: "a\nbc", selectionStart: 4 } });
    });

    expect(screen.getByText("Ln 2, Col 3")).toBeDefined();
  });
});
