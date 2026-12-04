// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { WhatWeCount } from "./what-we-count";

afterEach(cleanup);

describe("WhatWeCount", () => {
  it("lists what never leaves the editor", () => {
    render(<WhatWeCount />);

    for (const what of [
      "Your code.",
      "File names and paths.",
      "Keystrokes or window titles.",
      "Your email.",
    ]) {
      expect(screen.getByText(what)).toBeDefined();
    }
  });

  it("says who sees what, without promising more than the code does", () => {
    render(<WhatWeCount />);

    expect(screen.getByText("Everyone, on the board")).toBeDefined();
    expect(screen.getByText("Only you")).toBeDefined();
    // Staff actions are logged; looking at an account isn't, so the copy mustn't say it is.
    expect(screen.getByText(/everything they do is logged/)).toBeDefined();
    expect(screen.queryByText(/every look/)).toBeNull();
  });

  it("links to the privacy details and to Settings", () => {
    render(<WhatWeCount />);

    expect(
      screen.getByRole("link", { name: "Read the privacy details" }).getAttribute("href"),
    ).toContain("docs/extensions.md#privacy");
    expect(screen.getByRole("link", { name: "Settings" }).getAttribute("href")).toBe(
      "/settings#data",
    );
  });
});
