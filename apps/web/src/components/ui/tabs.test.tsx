// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { Tab, TabList, TabPanel, Tabs } from "./tabs";

afterEach(cleanup);

function Range() {
  const [value, setValue] = useState("7d");
  return (
    <Tabs value={value} onValueChange={setValue}>
      <TabList aria-label="Range">
        <Tab value="7d">7 days</Tab>
        <Tab value="30d">30 days</Tab>
      </TabList>
      <TabPanel value={value}>Showing {value}</TabPanel>
    </Tabs>
  );
}

describe("Tabs", () => {
  it("is a labelled tab list with the chosen tab selected", () => {
    render(<Range />);

    expect(screen.getByRole("tablist", { name: "Range" })).toBeDefined();
    expect(screen.getByRole("tab", { name: "7 days" }).getAttribute("aria-selected")).toBe("true");
    expect(screen.getByRole("tabpanel").textContent).toBe("Showing 7d");
  });

  it("switches with the arrow keys", async () => {
    render(<Range />);
    const first = screen.getByRole("tab", { name: "7 days" });
    first.focus();

    fireEvent.keyDown(first, { key: "ArrowRight" });

    // Radix moves the focus on the next tick.
    const second = screen.getByRole("tab", { name: "30 days" });
    await waitFor(() => expect(document.activeElement).toBe(second));
    expect(second.getAttribute("aria-selected")).toBe("true");
    expect(screen.getByRole("tabpanel").textContent).toBe("Showing 30d");
  });

  it("switches when a tab is pressed", () => {
    render(<Range />);

    fireEvent.mouseDown(screen.getByRole("tab", { name: "30 days" }), { button: 0 });

    expect(screen.getByRole("tabpanel").textContent).toBe("Showing 30d");
  });
});
