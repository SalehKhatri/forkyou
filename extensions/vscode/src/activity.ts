import type { Presence } from "./presence.js";
import type { SessionTracker } from "./tracker.js";

/** What receives activity: the session tracker, and presence alongside it. */
export type ActivitySink = Pick<SessionTracker, "activity" | "keepAlive" | "end" | "tick">;

/**
 * Every editor event goes to both the session tracker and presence. Ending a session (the window
 * lost focus or tracking stopped) only stops the heartbeat (`Presence.leftWindow`); signing out and
 * closing VS Code call `presence.inactive()` themselves.
 */
export function activitySink(tracker: ActivitySink, presence: Presence): ActivitySink {
  return {
    activity: (workContext, lines) => {
      tracker.activity(workContext, lines);
      presence.active(workContext.language);
    },
    keepAlive: () => {
      tracker.keepAlive();
      presence.active();
    },
    end: () => {
      tracker.end();
      presence.leftWindow();
    },
    tick: () => {
      tracker.tick();
      presence.tick();
    },
  };
}
