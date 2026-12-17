// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { WhatWeCount } from "./what-we-count";

afterEach(cleanup);

/** The cells of one row of the "Who sees what" table: Everyone, Only you, Moderators. */
function row(name: string) {
  const header = screen.getByRole("rowheader", { name });
  const cells = within(header.closest("tr") as HTMLElement).getAllByRole("cell");
  // What a screen reader hears: the hidden "Yes"/"No", or the qualified text.
  return cells.map((c) => c.querySelector(".sr-only")?.textContent ?? c.textContent);
}

describe("WhatWeCount", () => {
  it("lists what a session carries and what never leaves the editor", () => {
    render(<WhatWeCount />);

    for (const what of ["Time spent", "The language", "Lines changed, as counts"]) {
      expect(screen.getByText(what)).toBeDefined();
    }
    for (const what of [
      "Your code",
      "File names and paths",
      "Keystrokes and window titles",
      "Your email",
    ]) {
      expect(screen.getByText(what)).toBeDefined();
    }
  });

  it("shows project names to you alone", () => {
    render(<WhatWeCount />);

    expect(row("Project names")).toEqual(["No", "Yes", "No"]);
  });

  it("shows your row's badges to everyone, and moment badges only if you allow it", () => {
    render(<WhatWeCount />);

    expect(row("Pinned badges, row style and title")).toEqual(["Yes", "Yes", "Yes"]);
    expect(row("Moment badges, like Night owl")).toEqual([
      "if you allow it",
      "Yes",
      "if you allow it",
    ]);
  });

  it("keeps your time zone to you alone", () => {
    render(<WhatWeCount />);

    expect(row("Your time zone, for badges and your streak")).toEqual(["No", "Yes", "No"]);
  });

  it("shows your streak and badges to everyone on your profile, unless you turn it off", () => {
    render(<WhatWeCount />);

    expect(row("Your streak, in days, and every badge")).toEqual([
      "unless you turn it off",
      "Yes",
      "Yes",
    ]);
  });

  it("shows the coding-now dot to everyone only if you allow it, and never to moderators", () => {
    render(<WhatWeCount />);

    expect(row("“Coding now” dot and language")).toEqual(["if you allow it", "Yes", "No"]);
  });

  it("shows moderators how many keys you have, never the keys", () => {
    render(<WhatWeCount />);

    expect(row("API keys")).toEqual(["No", "Yes", "how many"]);
  });

  it("says moderators' actions are logged, without promising more than the code does", () => {
    render(<WhatWeCount />);

    expect(screen.getByText(/everything they do is logged/)).toBeDefined();
    expect(screen.queryByText(/every look/)).toBeNull();
  });

  it("links to the privacy details, the demo and Settings", () => {
    render(<WhatWeCount />);

    expect(
      screen.getByRole("link", { name: "Read the privacy details" }).getAttribute("href"),
    ).toContain("docs/extensions.md#privacy");
    expect(screen.getByRole("link", { name: "demo above" }).getAttribute("href")).toBe("#demo-h");
    expect(screen.getByRole("link", { name: "Settings" }).getAttribute("href")).toBe(
      "/settings#data",
    );
  });
});
