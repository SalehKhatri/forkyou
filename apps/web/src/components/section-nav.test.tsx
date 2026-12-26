// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SectionNav } from "./section-nav";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  // Set per test below; removing it brings back jsdom's own.
  delete (document.documentElement as { scrollHeight?: number }).scrollHeight;
  delete (document.documentElement as { clientHeight?: number }).clientHeight;
});

/** A stand-in IntersectionObserver whose `report` says which sections are in the reading band. */
function stubObserver() {
  let callback: IntersectionObserverCallback = () => {};
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      constructor(cb: IntersectionObserverCallback) {
        callback = cb;
      }
      observe() {}
      disconnect() {}
    },
  );
  return (id: string, isIntersecting: boolean) =>
    act(() =>
      callback(
        [{ target: { id }, isIntersecting } as unknown as IntersectionObserverEntry],
        {} as IntersectionObserver,
      ),
    );
}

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

  it("keeps the clicked section marked until you scroll yourself, then follows the page", () => {
    const report = stubObserver();
    render(
      <>
        <SectionNav label="Settings sections" sections={SECTIONS} />
        <div id="account" />
        <div id="privacy" />
      </>,
    );
    const current = () => screen.getByRole("link", { current: true }).textContent;

    fireEvent.click(screen.getByRole("link", { name: "Account" }));
    report("privacy", true);
    expect(current()).toBe("Account");

    act(() => {
      window.dispatchEvent(new Event("scrollend"));
    });
    report("privacy", true);
    expect(current()).toBe("Account");

    act(() => {
      window.dispatchEvent(new Event("wheel"));
    });
    report("privacy", true);
    expect(current()).toBe("Privacy");
  });

  it("keeps the hold when the link is followed with the keyboard: keydown comes before the click", () => {
    const report = stubObserver();
    render(
      <>
        <SectionNav label="Settings sections" sections={SECTIONS} />
        <div id="account" />
        <div id="privacy" />
      </>,
    );
    const account = screen.getByRole("link", { name: "Account" });

    fireEvent.keyDown(account, { key: "Enter" });
    fireEvent.click(account);
    report("privacy", true);

    expect(screen.getByRole("link", { current: true }).textContent).toBe("Account");
  });

  describe("at the end of the page", () => {
    const page = (scrollHeight: number, scrollY: number) => {
      for (const [key, value] of [
        ["scrollHeight", scrollHeight],
        ["clientHeight", 800],
      ] as const) {
        Object.defineProperty(document.documentElement, key, { configurable: true, value });
      }
      vi.stubGlobal("scrollY", scrollY);
    };

    it("marks the last section once you scroll to the end", () => {
      stubObserver();
      page(2000, 0);
      render(<SectionNav label="Settings sections" sections={SECTIONS} />);

      page(2000, 1200);
      act(() => {
        window.dispatchEvent(new Event("scroll"));
      });

      expect(screen.getByRole("link", { name: "Privacy" }).getAttribute("aria-current")).toBe(
        "true",
      );
    });

    it("keeps a clicked section marked at the end until you scroll yourself", () => {
      stubObserver();
      page(2000, 0);
      render(<SectionNav label="Settings sections" sections={SECTIONS} />);

      fireEvent.click(screen.getByRole("link", { name: "Account" }));
      page(2000, 1200);
      act(() => {
        window.dispatchEvent(new Event("scroll"));
      });
      expect(screen.getByRole("link", { name: "Account" }).getAttribute("aria-current")).toBe(
        "true",
      );

      act(() => {
        window.dispatchEvent(new Event("wheel"));
        window.dispatchEvent(new Event("scroll"));
      });
      expect(screen.getByRole("link", { name: "Privacy" }).getAttribute("aria-current")).toBe(
        "true",
      );
    });

    it("doesn't on a page too short to scroll", () => {
      stubObserver();
      page(700, 0);
      render(<SectionNav label="Settings sections" sections={SECTIONS} />);

      act(() => {
        window.dispatchEvent(new Event("scroll"));
      });

      expect(screen.getByRole("link", { name: "Account" }).getAttribute("aria-current")).toBe(
        "true",
      );
    });
  });
});
