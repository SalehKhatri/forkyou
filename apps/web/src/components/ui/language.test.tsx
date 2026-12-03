// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { LanguageLogo, LanguageLogos } from "./language";

afterEach(cleanup);

describe("LanguageLogo", () => {
  it("shows the language's logo, decorative by default because the name sits next to it", () => {
    const { container } = render(<LanguageLogo language="typescript" />);
    const img = container.querySelector("img");

    expect(img?.getAttribute("src")).toBe("/languages/typescript.svg");
    expect(img?.getAttribute("alt")).toBe("");
  });

  it("is named when it stands alone", () => {
    render(<LanguageLogo language="typescriptreact" labelled />);

    expect(screen.getByRole("img", { name: "TSX" }).getAttribute("src")).toBe(
      "/languages/react.svg",
    );
  });

  it("marks a mostly black logo to be inverted on dark surfaces", () => {
    const { container } = render(<LanguageLogo language="rust" />);

    expect(container.querySelector("img")?.classList.contains("logo-dark")).toBe(true);
  });

  it("never marks a colourful logo", () => {
    const { container } = render(<LanguageLogo language="python" />);

    expect(container.querySelector("img")?.classList.contains("logo-dark")).toBe(false);
  });

  it("shows a neutral icon for a language without a logo, named when it stands alone", () => {
    const { container } = render(<LanguageLogo language="sql" labelled />);

    expect(container.querySelector("img")).toBeNull();
    expect(screen.getByRole("img", { name: "SQL" }).tagName.toLowerCase()).toBe("svg");
  });
});

describe("LanguageLogos", () => {
  it("shows the top four by name, then how many more", () => {
    render(<LanguageLogos languages={["typescript", "rust", "go", "python", "sql", "c", "zig"]} />);

    const items = screen.getAllByRole("listitem");
    expect(items).toHaveLength(5);
    expect(screen.getByRole("img", { name: "TypeScript" })).toBeDefined();
    expect(screen.getByRole("img", { name: "Python" })).toBeDefined();
    expect(screen.queryByRole("img", { name: "SQL" })).toBeNull();
    expect(items[4]?.textContent).toBe("+3");
    expect(items[4]?.getAttribute("aria-label")).toBe("and 3 more");
  });

  it('has no "+" when there are four or fewer', () => {
    render(<LanguageLogos languages={["typescript", "go"]} />);

    expect(screen.getAllByRole("listitem")).toHaveLength(2);
    expect(screen.queryByText(/^\+/)).toBeNull();
  });

  it("renders nothing without languages", () => {
    const { container } = render(<LanguageLogos languages={[]} />);

    expect(container.innerHTML).toBe("");
  });
});
