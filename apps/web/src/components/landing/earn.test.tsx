// @vitest-environment jsdom
import { existsSync } from "node:fs";
import { join } from "node:path";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { Earn } from "./earn";

afterEach(cleanup);

describe("Earn", () => {
  it("never says these features are coming soon, because ForkYou launches with them", () => {
    const { container } = render(<Earn />);

    expect(container.textContent).not.toMatch(/soon/i);
  });

  it("names every badge for screen readers", () => {
    render(<Earn />);

    for (const name of [
      "Spark, a 3-day streak",
      "Kindling, a 7-day streak",
      "Bonfire, a 30-day streak",
      "Centurion, a 100-day streak",
      "Branching out, 10 hours coded",
      "Night owl",
    ]) {
      expect(screen.getByRole("img", { name })).toBeDefined();
    }
  });

  it("uses badge artwork that exists in public/brand", () => {
    const { container } = render(<Earn />);
    const files = new Set(
      [...container.querySelectorAll("img")].map((img) => img.getAttribute("src")),
    );

    for (const src of files) {
      // Vitest runs from apps/web. Under jsdom, import.meta.url isn't a file path.
      const path = join(process.cwd(), "public", src ?? "");
      expect(existsSync(path)).toBe(true);
    }
  });

  it("shows one sample row per row style", () => {
    render(<Earn />);

    for (const style of ["Gold", "Night", "Ember", "Pixel", "Neon"]) {
      expect(screen.getByText(style)).toBeDefined();
    }
  });
});
