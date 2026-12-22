import type { Presence } from "./presence.js";
import type { SessionTracker } from "./tracker.js";

export type ActivitySink = Pick<SessionTracker, "activity" | "keepAlive" | "end" | "tick">;

/**
 * Sends every event to both. `end()` (blur, tracking stopped) only stops presence's heartbeat;
 * signing out and closing VS Code call `presence.inactive()` themselves.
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
