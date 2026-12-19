import type { PresenceInput } from "@forkyou/shared";
import { beforeEach, describe, expect, it } from "vitest";
import { activitySink } from "./activity.js";
import { Presence } from "./presence.js";
import { IDLE_MS, type WorkContext } from "./tracker.js";

const SECOND = 1000;
const CODE: WorkContext = { language: "typescript", project: "forkyou" };
const ONLINE_TS = { online: true, editor: "vscode", language: "typescript" };

let now: number;
let sent: PresenceInput[];
let trackerCalls: string[];
let presence: Presence;

beforeEach(() => {
  now = Date.parse("2026-12-18T12:00:00.000Z");
  sent = [];
  trackerCalls = [];
  presence = new Presence({
    send: async (_key, body) => {
      sent.push(body);
    },
    getKey: async () => "fy_example",
    now: () => now,
  });
});

const tracker = {
  activity: () => trackerCalls.push("activity"),
  keepAlive: () => trackerCalls.push("keepAlive"),
  end: () => trackerCalls.push("end"),
  tick: () => trackerCalls.push("tick"),
};

/** Lets the fire-and-forget sends finish. */
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

describe("activitySink", () => {
  it("passes every event to the session tracker", () => {
    const sink = activitySink(tracker, presence);

    sink.activity(CODE);
    sink.keepAlive();
    sink.tick();
    sink.end();

    expect(trackerCalls).toEqual(["activity", "keepAlive", "tick", "end"]);
  });

  it("keeps you online when the window loses focus, so you can see your dot on the board", async () => {
    const sink = activitySink(tracker, presence);

    sink.activity(CODE);
    now += 5 * SECOND;
    sink.end();
    await settle();

    expect(sent).toEqual([ONLINE_TS]);
  });

  it("stops the heartbeat once the window loses focus, leaving the server to time you out", async () => {
    const sink = activitySink(tracker, presence);

    sink.activity(CODE);
    sink.end();
    now += 70 * SECOND;
    sink.tick();
    now += IDLE_MS;
    sink.tick();
    await settle();

    expect(sent).toEqual([ONLINE_TS]);
  });

  it("goes online again on the first activity after coming back", async () => {
    const sink = activitySink(tracker, presence);

    sink.activity(CODE);
    sink.end();
    now += 5 * SECOND;
    sink.activity(CODE);
    await settle();

    expect(sent).toEqual([ONLINE_TS, ONLINE_TS]);
  });

  it("still sends offline when you sign out or close VS Code after leaving the window", async () => {
    const sink = activitySink(tracker, presence);

    sink.activity(CODE);
    sink.end();
    await presence.inactive();

    expect(sent).toEqual([ONLINE_TS, { online: false }]);
  });

  it("never sends offline while you move between two VS Code windows", async () => {
    const other = new Presence({
      send: async (_key, body) => {
        sent.push(body);
      },
      getKey: async () => "fy_example",
      now: () => now,
    });
    const first = activitySink(tracker, presence);
    const second = activitySink(tracker, other);

    first.activity(CODE);
    first.end();
    for (let s = 0; s < 300; s += 10) {
      now += 10 * SECOND;
      second.activity(CODE);
      first.tick();
      second.tick();
    }
    await settle();

    expect(sent).not.toContainEqual({ online: false });
  });
});
