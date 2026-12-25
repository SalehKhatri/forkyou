// Live friend events (ADR 0028).
import { type FriendEventData, type FriendEventType, friendEventDataSchema } from "@forkyou/shared";

/** The parts of `EventSource` this uses, so tests can pass a fake. */
export type EventSourceLike = {
  readonly readyState: number;
  addEventListener(type: string, listener: (event: MessageEvent<string>) => void): void;
  close(): void;
};
export type VisibilityLike = {
  readonly visibilityState: DocumentVisibilityState;
  addEventListener(type: "visibilitychange", listener: () => void): void;
  removeEventListener(type: "visibilitychange", listener: () => void): void;
};

export type FriendEventHandlers = {
  /** The stream is open and subscribed: catch up on anything sent while it wasn't. */
  onReady: () => void;
  onEvent: (type: FriendEventType, data: FriendEventData) => void;
};

const EVENT_TYPES: FriendEventType[] = ["friend_request", "friend_accepted"];

/**
 * Open only while the page is visible; a refused stream waits for the tab to show again. Events
 * sent while closed are lost, so every `ready` (reconnects too) asks the caller to catch up.
 */
export function watchFriendEvents(
  handlers: FriendEventHandlers,
  {
    open = (url) => new EventSource(url),
    doc = document,
    url = "/api/v1/me/events",
  }: { open?: (url: string) => EventSourceLike; doc?: VisibilityLike; url?: string } = {},
): () => void {
  let source: EventSourceLike | null = null;

  function connect() {
    if (source) return;
    const s = open(url);
    source = s;
    s.addEventListener("ready", () => handlers.onReady());
    for (const type of EVENT_TYPES) {
      s.addEventListener(type, (event) => {
        const data = parse(event.data);
        if (data) handlers.onEvent(type, data);
      });
    }
  }
  function disconnect() {
    source?.close();
    source = null;
  }
  function onVisibility() {
    if (doc.visibilityState !== "visible") {
      disconnect();
      return;
    }
    // EventSource.CLOSED (2): the server refused it, or it gave up. Coming back is a fresh try.
    if (source?.readyState === 2) disconnect();
    connect();
  }

  if (doc.visibilityState === "visible") connect();
  doc.addEventListener("visibilitychange", onVisibility);
  return () => {
    doc.removeEventListener("visibilitychange", onVisibility);
    disconnect();
  };
}

/** The event's data, or null if it isn't what the contract says (ignored, never thrown). */
function parse(raw: string): FriendEventData | null {
  try {
    const result = friendEventDataSchema.safeParse(JSON.parse(raw));
    return result.success ? result.data : null;
  } catch {
    return null;
  }
}

const FRIENDS_CHANGED = "forkyou:friends-changed";

/**
 * Tells the rest of the page you changed your friends here (accepted, declined, removed…). No
 * live event comes back for your own changes, so this is how the header's count follows them.
 */
export function announceFriendsChanged() {
  window.dispatchEvent(new Event(FRIENDS_CHANGED));
}

export function onFriendsChanged(listener: () => void): () => void {
  window.addEventListener(FRIENDS_CHANGED, listener);
  return () => window.removeEventListener(FRIENDS_CHANGED, listener);
}

export function acceptedLine(usernames: string[]): string | null {
  const [first, ...rest] = usernames;
  if (first === undefined) return null;
  if (rest.length === 0) return `${first} accepted your friend request.`;
  const others = rest.length === 1 ? "1 other" : `${rest.length} others`;
  return `${first} and ${others} accepted your friend requests.`;
}
