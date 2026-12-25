// @vitest-environment jsdom
import type { StaffOverview } from "@forkyou/shared";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { DaysChart } from "./days-chart";

afterEach(cleanup);

const DAYS: StaffOverview["days"] = Array.from({ length: 30 }, (_, i) => ({
  day: `2026-11-${String(i + 1).padStart(2, "0")}`,
  signups: i,
  activeUsers: i + 1,
  seconds: 3600,
}));

const slider = () => screen.getByRole("slider", { name: "People coding, last 30 days" });

describe("DaysChart", () => {
  it("is one control, a slider over the days, starting on the last", () => {
    render(<DaysChart days={DAYS} />);

    expect(screen.queryAllByRole("button")).toHaveLength(0);
    expect(slider().getAttribute("aria-valuenow")).toBe("29");
    expect(slider().getAttribute("aria-valuetext")).toBe("30 Nov 2026: 30 coded");
  });

  it("steps a day with the arrows, a week with Page Up and Down, and jumps with Home and End", () => {
    render(<DaysChart days={DAYS} />);

    fireEvent.keyDown(slider(), { key: "ArrowLeft" });
    expect(slider().getAttribute("aria-valuenow")).toBe("28");
    fireEvent.keyDown(slider(), { key: "PageDown" });
    expect(slider().getAttribute("aria-valuenow")).toBe("21");
    fireEvent.keyDown(slider(), { key: "Home" });
    expect(slider().getAttribute("aria-valuenow")).toBe("0");
    fireEvent.keyDown(slider(), { key: "ArrowLeft" });
    expect(slider().getAttribute("aria-valuenow")).toBe("0");
    fireEvent.keyDown(slider(), { key: "End" });
    expect(slider().getAttribute("aria-valuenow")).toBe("29");
  });

  it("picks the day under a tap anywhere on the chart", () => {
    render(<DaysChart days={DAYS} />);
    slider().getBoundingClientRect = () => ({ left: 0, width: 300 }) as DOMRect;

    fireEvent.pointerDown(slider(), { clientX: 5, pointerId: 1 });

    expect(slider().getAttribute("aria-valuenow")).toBe("0");
    expect(screen.getByText("1 Nov 2026")).toBeDefined();
  });

  it("follows a drag across the bars, and ignores a right-click", () => {
    render(<DaysChart days={DAYS} />);
    const chart = slider();
    chart.getBoundingClientRect = () => ({ left: 0, width: 300 }) as DOMRect;
    let captured = false;
    chart.setPointerCapture = () => {
      captured = true;
    };
    chart.hasPointerCapture = () => captured;

    fireEvent.pointerDown(chart, { clientX: 295, pointerId: 1, button: 2 });
    expect(chart.getAttribute("aria-valuenow")).toBe("29");

    fireEvent.pointerDown(chart, { clientX: 5, pointerId: 1, button: 0 });
    fireEvent.pointerMove(chart, { clientX: 155, pointerId: 1 });

    expect(chart.getAttribute("aria-valuenow")).toBe("15");
  });
});
