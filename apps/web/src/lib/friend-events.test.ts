import { describe, expect, it, vi } from "vitest";
import {
  acceptedLine,
  type EventSourceLike,
  type VisibilityLike,
  watchFriendEvents,
} from "./friend-events";

class FakeSource implements EventSourceLike {
  readyState = 1;
  closed = false;
  private listeners = new Map<string, ((event: MessageEvent<string>) => void)[]>();
  addEventListener(type: string, listener: (event: MessageEvent<string>) => void) {
    this.listeners.set(type, [...(this.listeners.get(type) ?? []), listener]);
  }
  close() {
    this.closed = true;
    this.readyState = 2;
  }
  emit(type: string, data = "{}") {
    for (const l of this.listeners.get(type) ?? []) l({ data } as MessageEvent<string>);
  }
}

class FakeDoc implements VisibilityLike {
  visibilityState: DocumentVisibilityState = "visible";
  private listener: (() => void) | null = null;
  addEventListener(_: "visibilitychange", listener: () => void) {
    this.listener = listener;
  }
  removeEventListener() {
    this.listener = null;
  }
  set(state: DocumentVisibilityState) {
    this.visibilityState = state;
    this.listener?.();
  }
}

function setup(visible = true) {
  const sources: FakeSource[] = [];
  const doc = new FakeDoc();
  doc.visibilityState = visible ? "visible" : "hidden";
  const onReady = vi.fn();
  const onEvent = vi.fn();
  const stop = watchFriendEvents(
    { onReady, onEvent },
    {
      doc,
      open: (url) => {
        expect(url).toBe("/api/v1/me/events");
        const s = new FakeSource();
        sources.push(s);
        return s;
      },
    },
  );
  return { sources, doc, onReady, onEvent, stop };
}

describe("watchFriendEvents", () => {
  it("opens one stream while the page is visible, and asks to catch up once it's ready", () => {
    const { sources, onReady } = setup();

    sources[0]?.emit("ready");

    expect(sources).toHaveLength(1);
    expect(onReady).toHaveBeenCalledTimes(1);
  });

  it("passes on friend requests and acceptances with who, avatar or not", () => {
    const { sources, onEvent } = setup();

    sources[0]?.emit(
      "friend_request",
      '{"username":"linus","avatarUrl":"https://avatars.githubusercontent.com/u/2"}',
    );
    sources[0]?.emit("friend_accepted", '{"username":"ada"}');

    expect(onEvent.mock.calls).toEqual([
      [
        "friend_request",
        { username: "linus", avatarUrl: "https://avatars.githubusercontent.com/u/2" },
      ],
      ["friend_accepted", { username: "ada", avatarUrl: null }],
    ]);
  });

  it("ignores an event whose data isn't what the contract says", () => {
    const { sources, onEvent } = setup();

    sources[0]?.emit("friend_request", "not json");
    sources[0]?.emit("friend_request", '{"user":"linus"}');

    expect(onEvent).not.toHaveBeenCalled();
  });

  it("doesn't open a stream for a hidden page, and opens one when it's shown", () => {
    const { sources, doc } = setup(false);
    expect(sources).toHaveLength(0);

    doc.set("visible");

    expect(sources).toHaveLength(1);
  });

  it("closes the stream while hidden and opens a new one when the tab comes back", () => {
    const { sources, doc, onReady } = setup();

    doc.set("hidden");
    expect(sources[0]?.closed).toBe(true);
    doc.set("visible");
    sources[1]?.emit("ready");

    expect(sources).toHaveLength(2);
    expect(onReady).toHaveBeenCalledTimes(1);
  });

  it("leaves a refused stream closed until the tab is shown again", () => {
    const { sources, doc } = setup();
    const refused = sources[0] as FakeSource;
    refused.readyState = 2;

    doc.set("visible");

    expect(refused.closed).toBe(true);
    expect(sources).toHaveLength(2);
  });

  it("stops listening and closes the stream when stopped", () => {
    const { sources, doc, stop } = setup();

    stop();
    doc.set("hidden");
    doc.set("visible");

    expect(sources).toHaveLength(1);
    expect(sources[0]?.closed).toBe(true);
  });
});

describe("acceptedLine", () => {
  it("names one person, or the first and how many others", () => {
    expect(acceptedLine([])).toBeNull();
    expect(acceptedLine(["ada"])).toBe("ada accepted your friend request.");
    expect(acceptedLine(["ada", "linus"])).toBe("ada and 1 other accepted your friend requests.");
    expect(acceptedLine(["ada", "linus", "grace"])).toBe(
      "ada and 2 others accepted your friend requests.",
    );
  });
});
