// @vitest-environment jsdom
import { sessionInputSchema } from "@forkyou/shared";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { WhatWeCount } from "./what-we-count";

afterEach(cleanup);

describe("WhatWeCount", () => {
  it("lists exactly the fields a session sends, from the shared schema", () => {
    render(<WhatWeCount />);
    const receipt = screen.getByRole("heading", { name: "WHAT LEAVES YOUR EDITOR" }).closest("div")
      ?.parentElement as HTMLElement;

    const fields = [...receipt.querySelectorAll("dt")].map((dt) => dt.textContent?.split(" ")[0]);

    expect(fields).toEqual(Object.keys(sessionInputSchema.shape));
  });

  it("lists what never leaves the editor", () => {
    render(<WhatWeCount />);

    for (const what of [
      "Your code",
      "File names and paths",
      "Keystrokes and window titles",
      "Your email",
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
