// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { WhatWeCount } from "./what-we-count";

afterEach(cleanup);

/** The cells of one row of the "Who sees what" table: Everyone, Friends, Only you, Moderators. */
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

    expect(row("Project names")).toEqual(["No", "No", "Yes", "No"]);
  });

  it("shows your row's badges to everyone, and moment badges only if you allow it", () => {
    render(<WhatWeCount />);

    expect(row("Pinned badges, row style and title")).toEqual(["Yes", "Yes", "Yes", "Yes"]);
    expect(row("Moment badges, like Night owl")).toEqual([
      "if you allow it",
      "if you allow it",
      "Yes",
      "if you allow it",
    ]);
  });

  it("shows a display name to everyone, beside your username", () => {
    render(<WhatWeCount />);

    expect(row("Display name, beside your username")).toEqual(["Yes", "Yes", "Yes", "Yes"]);
  });

  it("keeps your time zone to you alone", () => {
    render(<WhatWeCount />);

    expect(row("Your time zone, for badges, your streak and your week")).toEqual([
      "No",
      "No",
      "Yes",
      "No",
    ]);
  });

  it("shows your streak and badges to everyone on your profile, unless you turn it off", () => {
    render(<WhatWeCount />);

    expect(row("Your streak, in days, and every badge")).toEqual([
      "unless you hide your profile",
      "Yes",
      "Yes",
      "Yes",
    ]);
  });

  it("shows the coding-now dot only if you allow it, and moderators when you were last seen", () => {
    render(<WhatWeCount />);

    expect(row("“Coding now” dot and language")).toEqual([
      "if you allow it",
      "if you allow it",
      "Yes",
      "last seen",
    ]);
  });

  it("shows moderators how many keys you have, never the keys", () => {
    render(<WhatWeCount />);

    expect(row("API keys")).toEqual(["No", "No", "Yes", "how many"]);
  });

  it("has a column for friends, between everyone and you", () => {
    render(<WhatWeCount />);

    expect(screen.getAllByRole("columnheader").map((h) => h.textContent)).toEqual([
      "What",
      "Everyone",
      "Friends",
      "Only you",
      "Moderators",
    ]);
  });

  it("shows friends your time over every window, which everyone sees only in the top 100", () => {
    render(<WhatWeCount />);

    expect(row("Time in the last 24 hours and 30 days")).toEqual([
      "if you're in the top 100",
      "Yes",
      "Yes",
      "Yes",
    ]);
  });

  it("lets the table alone scroll, as a region a keyboard can reach", () => {
    render(<WhatWeCount />);

    const region = screen.getByRole("region", { name: "Who sees what, table" });
    expect(region.getAttribute("tabindex")).toBe("0");
    expect(region.querySelector("table")).not.toBeNull();
  });

  it("never shows friends your days and hours", () => {
    render(<WhatWeCount />);

    expect(row("Every day and hour, lines changed")).toEqual(["No", "No", "Yes", "Yes"]);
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
