// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { smoothAnchors } from "./smooth-anchors";

let cleanup: () => void;
let reduce = false;
const scrollIntoView = vi.fn();

function page() {
  document.body.innerHTML = `<a href="#demo">demo</a><h2 id="demo">Demo</h2>`;
  const target = document.getElementById("demo") as HTMLElement;
  target.scrollIntoView = scrollIntoView;
  return document.querySelector("a") as HTMLAnchorElement;
}

function click(link: HTMLAnchorElement, init: MouseEventInit = {}) {
  const event = new MouseEvent("click", { bubbles: true, cancelable: true, button: 0, ...init });
  link.dispatchEvent(event);
  return event;
}

beforeEach(() => {
  reduce = false;
  scrollIntoView.mockReset();
  window.matchMedia = vi.fn(() => ({ matches: reduce })) as unknown as typeof window.matchMedia;
  cleanup = smoothAnchors();
});
afterEach(() => cleanup());

describe("smoothAnchors", () => {
  it("glides to the target, however far, keeps the hash and moves focus there", () => {
    const event = click(page());

    expect(event.defaultPrevented).toBe(true);
    expect(scrollIntoView).toHaveBeenCalledWith({ behavior: "smooth", block: "start" });
    expect(window.location.hash).toBe("#demo");
    expect(document.activeElement?.id).toBe("demo");
  });

  it("jumps under reduced motion", () => {
    reduce = true;
    click(page());

    expect(scrollIntoView).toHaveBeenCalledWith({ behavior: "auto", block: "start" });
  });

  it("scrolls again when you follow the link you're already on", () => {
    const link = page();
    click(link);
    scrollIntoView.mockReset();

    click(link);

    expect(scrollIntoView).toHaveBeenCalledTimes(1);
  });

  it("marks only a target it made focusable, so others keep their focus rings", () => {
    click(page());
    expect(document.getElementById("demo")?.hasAttribute("data-anchor-target")).toBe(true);

    document.body.innerHTML = `<a href="#b">b</a><button id="b">B</button>`;
    const button = document.getElementById("b") as HTMLElement;
    button.scrollIntoView = scrollIntoView;
    click(document.querySelector("a") as HTMLAnchorElement);

    expect(button.hasAttribute("data-anchor-target")).toBe(false);
    expect(document.activeElement).toBe(button);
  });

  it("leaves modified clicks alone, like opening in a new tab", () => {
    const event = click(page(), { metaKey: true });

    expect(event.defaultPrevented).toBe(false);
  });

  it("adds no history entry when you follow the link you're already on", () => {
    const link = page();
    click(link);
    const length = window.history.length;

    click(link);

    expect(window.history.length).toBe(length);
  });

  it("leaves a malformed link to the browser instead of throwing", () => {
    document.body.innerHTML = `<a href="#%E0">bad</a>`;

    expect(click(document.querySelector("a") as HTMLAnchorElement).defaultPrevented).toBe(false);
  });
});
