import { describe, expect, it } from "vitest";
import {
  DEMO_IDLE_MS,
  DEMO_START_TOTAL,
  type DemoDeps,
  demoActivity,
  demoTick,
  demoView,
  formatMinutes,
  initialDemo,
  SAMPLE_CODE,
} from "./demo-session";

/** An editor emptied out, so line counts in these tests start from zero. */
const empty = { ...initialDemo, text: "" };

function deps(): DemoDeps {
  let n = 0;
  return { newId: () => `id-${++n}`, stamp: (ms) => `t${ms}` };
}

const T0 = 1_000_000;
/** Real milliseconds for `seconds` of demo time (the clock runs 30× fast). */
const demo = (seconds: number) => (seconds * 1000) / 30;

describe("demoActivity", () => {
  it("opens a session on the first activity, with an id and a start time", () => {
    const s = demoActivity(empty, T0, deps(), "a");

    expect(s.open).toBe(true);
    expect(s.id).toBe("id-1");
    expect(s.startedAt).toBe(`t${T0}`);
    expect(demoView(s, T0).phase).toBe("Session open");
  });

  it("keeps the same session going while you keep typing", () => {
    const d = deps();
    let s = demoActivity(empty, T0, d, "a");
    s = demoActivity(s, T0 + 1000, d, "ab");

    expect(s.id).toBe("id-1");
    expect(s.lastMs).toBe(T0 + 1000);
  });
});

describe("demoTick", () => {
  it("leaves an open session alone while you're still within the idle limit", () => {
    const d = deps();
    const s = demoActivity(empty, T0, d, "a");

    expect(demoTick(s, T0 + DEMO_IDLE_MS, d)).toBe(s);
  });

  it("closes a quiet session at the last keystroke, so idle time never counts", () => {
    const d = deps();
    let s = demoActivity(empty, T0, d, "a");
    s = demoActivity(s, T0 + demo(90), d, "ab");
    s = demoTick(s, T0 + demo(90) + DEMO_IDLE_MS + 1, d);

    expect(s.open).toBe(false);
    expect(s.lastPayload?.durationSeconds).toBe(90);
  });

  it("changes the status bar total only when a session uploads", () => {
    const d = deps();
    let s = demoActivity(empty, T0, d, "a");
    s = demoActivity(s, T0 + demo(300), d, "a");

    expect(demoView(s, T0 + demo(300)).status).toBe(formatMinutes(DEMO_START_TOTAL));

    s = demoTick(s, T0 + demo(300) + DEMO_IDLE_MS + 1, d);

    expect(s.totalSeconds).toBe(DEMO_START_TOTAL + 300);
    expect(demoView(s, T0 + demo(400)).status).toBe("2h 19m");
    expect(demoView(s, T0 + demo(400)).phase).toBe("Uploaded 1 session");
  });

  it("splits a session at 15 minutes and carries on in a new part", () => {
    const d = deps();
    let s = demoActivity(empty, T0, d, "a");
    s = demoActivity(s, T0 + demo(899), d, "a");
    s = demoTick(s, T0 + demo(900), d);

    expect(s.open).toBe(true);
    expect(s.id).toBe("id-2");
    expect(s.lastPayload?.durationSeconds).toBe(900);
    expect(s.uploads).toBe(1);
  });

  it("counts the lines added in the session", () => {
    const d = deps();
    let s = demoActivity(empty, T0, d, "a");
    s = demoActivity(s, T0 + 100, d, "a\nb\nc");
    s = demoTick(s, T0 + 100 + DEMO_IDLE_MS + 1, d);

    expect(s.lastPayload?.linesAdded).toBe(3);
  });

  it("counts lines removed when you delete some", () => {
    const d = deps();
    let s = demoActivity(empty, T0, d, "a\nb\nc\nd");
    s = demoTick(s, T0 + DEMO_IDLE_MS + 1, d);
    s = demoActivity(s, T0 + 10_000, d, "a\nb");
    s = demoTick(s, T0 + 10_000 + DEMO_IDLE_MS + 1, d);

    expect(s.lastPayload?.linesAdded).toBe(0);
    expect(s.lastPayload?.linesRemoved).toBe(2);
  });

  it("does nothing when no session is open", () => {
    expect(demoTick(initialDemo, T0, deps())).toBe(initialDemo);
  });
});

describe("the sample file", () => {
  it("is what the editor opens with, and editing it counts from there", () => {
    const d = deps();
    const s = demoActivity(initialDemo, T0, d, `${SAMPLE_CODE}let x = 1;`);

    expect(initialDemo.text).toBe(SAMPLE_CODE);
    expect(demoView(s, T0).payload?.linesAdded).toBe(0);
  });
});

describe("demoView", () => {
  it("starts by inviting you to type, with nothing counted", () => {
    const v = demoView(initialDemo, T0);

    expect(v.phase).toBe("Waiting for you to type");
    expect(v.counted).toBe("0m counted");
    expect(v.status).toBe("2h 14m");
    expect(v.payload).toBeNull();
    expect(v.ember.mood).toBe("happy");
  });

  it("has Ember notice five new lines typed in the session", () => {
    const d = deps();
    let s = demoActivity(empty, T0, d, "1");
    s = demoActivity(s, T0 + 500, d, "1\n2\n3\n4\n5");

    expect(demoView(s, T0 + 500).ember.mood).toBe("shades");
  });

  it("has Ember say what was uploaded after a quiet spell", () => {
    const d = deps();
    let s = demoActivity(empty, T0, d, "a");
    s = demoActivity(s, T0 + demo(120), d, "a");
    s = demoTick(s, T0 + demo(120) + DEMO_IDLE_MS + 1, d);

    expect(demoView(s, T0 + demo(500)).ember.text).toBe(
      "Quiet for two minutes, so I closed the session at your last keystroke. 2m uploaded.",
    );
  });
});

describe("poking Ember", () => {
  it("changes her mood in every phase, so the poke shows", () => {
    const d = deps();
    const waiting = initialDemo;
    const typing = demoActivity(empty, T0, d, "a");
    const fiveLines = demoActivity(typing, T0 + 100, d, "1\n2\n3\n4\n5");
    const uploaded = demoTick(typing, T0 + DEMO_IDLE_MS + 1, d);

    for (const [s, at] of [
      [waiting, T0],
      [typing, T0],
      [fiveLines, T0 + 100],
      [uploaded, T0 + DEMO_IDLE_MS + 1],
    ] as const) {
      const v = demoView(s, at);
      expect(v.poke.mood).not.toBe(v.ember.mood);
      expect(v.poke.text).not.toBe(v.ember.text);
    }
  });
});

describe("formatMinutes", () => {
  it.each([
    [0, "0m"],
    [299, "4m"],
    [8040, "2h 14m"],
  ])("%i -> %s", (s, out) => {
    expect(formatMinutes(s)).toBe(out);
  });
});
