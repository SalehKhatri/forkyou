// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import { holdPageReady, markHydrated, resetPageReady } from "./page-ready";

const root = document.documentElement;

beforeEach(() => {
  resetPageReady();
  delete root.dataset.ready;
});

describe("page ready marker", () => {
  it("isn't set before hydration, and is set by it when nothing holds it", () => {
    expect(root.dataset.ready).toBeUndefined();
    markHydrated();
    expect(root.dataset.ready).toBe("true");
  });

  it("waits for every hold to be released", () => {
    const first = holdPageReady();
    const second = holdPageReady();
    markHydrated();
    first();
    expect(root.dataset.ready).toBeUndefined();
    second();
    expect(root.dataset.ready).toBe("true");
  });

  it("is taken away by a hold that starts after it was set", () => {
    markHydrated();
    const release = holdPageReady();
    expect(root.dataset.ready).toBeUndefined();
    release();
    expect(root.dataset.ready).toBe("true");
  });

  it("releases a hold once, however often its release is called", () => {
    const first = holdPageReady();
    holdPageReady();
    markHydrated();
    first();
    first();
    expect(root.dataset.ready).toBeUndefined();
  });
});
