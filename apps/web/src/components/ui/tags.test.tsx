// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { Avatar, Medal, ProgressBar } from "./tags";

afterEach(cleanup);

describe("Medal", () => {
  it("names the medal and shows the rank, so it doesn't rely on colour", () => {
    render(
      <>
        <Medal rank={1} />
        <Medal rank={2} />
        <Medal rank={3} />
      </>,
    );

    expect(screen.getByRole("img", { name: "Gold, first place" }).textContent).toBe("1");
    expect(screen.getByRole("img", { name: "Silver, second place" }).textContent).toBe("2");
    expect(screen.getByRole("img", { name: "Bronze, third place" }).textContent).toBe("3");
  });
});

describe("ProgressBar", () => {
  it("exposes its label and value to screen readers", () => {
    render(<ProgressBar value={88} label="Progress to passing tove" />);

    const bar = screen.getByRole("progressbar", { name: "Progress to passing tove" });

    expect(bar.getAttribute("aria-valuenow")).toBe("88");
  });

  it("clamps values outside 0 to 100 and rounds them", () => {
    render(
      <>
        <ProgressBar value={140} label="Over" />
        <ProgressBar value={-5} label="Under" />
        <ProgressBar value={33.6} label="Fraction" />
        <ProgressBar value={Number.NaN} label="Not a number" />
      </>,
    );

    expect(screen.getByRole("progressbar", { name: "Over" }).getAttribute("aria-valuenow")).toBe(
      "100",
    );
    expect(screen.getByRole("progressbar", { name: "Under" }).getAttribute("aria-valuenow")).toBe(
      "0",
    );
    expect(
      screen.getByRole("progressbar", { name: "Fraction" }).getAttribute("aria-valuenow"),
    ).toBe("34");
    expect(
      screen.getByRole("progressbar", { name: "Not a number" }).getAttribute("aria-valuenow"),
    ).toBe("0");
  });
});

describe("Avatar", () => {
  it("shows the first letter when there's no picture", () => {
    const { container } = render(<Avatar src={null} name="ada" />);

    expect(container.textContent).toBe("A");
  });

  it("sizes the letter with the avatar, never below 12px", () => {
    const big = render(<Avatar src={null} name="ada" size={80} />);
    expect((big.container.firstChild as HTMLElement).style.fontSize).toBe("32px");
    cleanup();

    const small = render(<Avatar src={null} name="ada" size={24} />);
    expect((small.container.firstChild as HTMLElement).style.fontSize).toBe("12px");
  });

  it("uses LED colours for a missing picture on a dark panel", () => {
    const { container } = render(<Avatar src={null} name="ada" onLedPanel />);

    expect((container.firstChild as HTMLElement).className).toContain("bg-led-off");
  });

  it("is decorative, because the name is always shown next to it", () => {
    const { container } = render(<Avatar src="https://example.com/ada.png" name="ada" />);

    expect(container.querySelector("img")?.getAttribute("alt")).toBe("");
  });
});
