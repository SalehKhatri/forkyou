// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { SectionNav } from "./section-nav";

afterEach(cleanup);

const SECTIONS = [
  { id: "account", label: "Account" },
  { id: "privacy", label: "Privacy" },
];

describe("SectionNav", () => {
  it("links to each section and marks the first as current to start with", () => {
    render(<SectionNav label="Settings sections" sections={SECTIONS} />);

    expect(screen.getByRole("navigation", { name: "Settings sections" })).toBeDefined();
    expect(screen.getByRole("link", { name: "Account" }).getAttribute("href")).toBe("#account");
    expect(screen.getByRole("link", { name: "Account" }).getAttribute("aria-current")).toBe("true");
    expect(screen.getByRole("link", { name: "Privacy" }).hasAttribute("aria-current")).toBe(false);
  });

  it("marks a section as current when you follow its link", () => {
    render(<SectionNav label="Settings sections" sections={SECTIONS} />);

    fireEvent.click(screen.getByRole("link", { name: "Privacy" }));

    expect(screen.getByRole("link", { name: "Privacy" }).getAttribute("aria-current")).toBe("true");
    expect(screen.getByRole("link", { name: "Account" }).hasAttribute("aria-current")).toBe(false);
  });
});
