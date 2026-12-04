import type { EmberLine } from "./ember";

/**
 * The landing page's typing demo: a small simulation of how the VS Code extension turns typing
 * into sessions (docs/tracking.md). It isn't the extension's code, but it follows its rules: a
 * session opens on activity, closes after the idle limit at the last activity (so idle time never
 * counts), splits at 15 minutes, and the status bar total changes only when a session uploads.
 * The demo clock runs 30 times fast, so 4 quiet seconds stand for the real 2 minutes.
 */
export const DEMO_SPEED = 30;
export const DEMO_IDLE_MS = 120_000 / DEMO_SPEED;
const MAX_SECONDS = 900;
/** Today's time in the status bar before the visitor types: 2h 14m. */
export const DEMO_START_TOTAL = 8_040;

export type DemoPayload = {
  id: string;
  startedAt: string;
  durationSeconds: number;
  linesAdded: number;
  linesRemoved: number;
};

/** The file the demo opens with. Visitors can change any of it. */
export const SAMPLE_CODE = `// Days in a row with any coding.
export function countStreak(days: string[]) {
  let streak = 0;
  for (const day of days) {
    if (!active(day)) break;
    streak++;
  }
  return streak;
}
`;

export type DemoState = {
  open: boolean;
  /** When the open session started, and the last activity in it (ms). */
  startMs: number;
  lastMs: number;
  id: string;
  startedAt: string;
  text: string;
  /** Lines in the file when the open session started, to count lines added and removed since. */
  linesAtStart: number;
  /** Seconds coded today, as the status bar shows. */
  totalSeconds: number;
  uploads: number;
  lastPayload: DemoPayload | null;
};

export const initialDemo: DemoState = {
  open: false,
  startMs: 0,
  lastMs: 0,
  id: "",
  startedAt: "",
  text: SAMPLE_CODE,
  linesAtStart: 0,
  totalSeconds: DEMO_START_TOTAL,
  uploads: 0,
  lastPayload: null,
};

const lineCount = (text: string) => (text ? text.split("\n").length : 0);
const demoSeconds = (fromMs: number, toMs: number) =>
  Math.min(MAX_SECONDS, Math.max(0, Math.round(((toMs - fromMs) / 1000) * DEMO_SPEED)));

/** Lines added and removed in the open session, from how the file's length changed. */
function lineChanges(state: DemoState): { linesAdded: number; linesRemoved: number } {
  const delta = lineCount(state.text) - state.linesAtStart;
  return { linesAdded: Math.max(0, delta), linesRemoved: Math.max(0, -delta) };
}

/** What the demo needs from outside, injected so tests can make it predictable. */
export type DemoDeps = { newId: () => string; stamp: (ms: number) => string };

/**
 * Typing, moving the cursor or clicking in the editor. Opens a session if none is open; either
 * way it moves the last activity forward. Pass the editor's text when it changed.
 */
export function demoActivity(
  state: DemoState,
  now: number,
  deps: DemoDeps,
  text?: string,
): DemoState {
  const nextText = text ?? state.text;
  if (state.open) return { ...state, lastMs: now, text: nextText };
  return {
    ...state,
    open: true,
    startMs: now,
    lastMs: now,
    id: deps.newId(),
    startedAt: deps.stamp(now),
    text: nextText,
    // Measured from the file as it was before this keystroke, so the keystroke itself counts.
    linesAtStart: lineCount(state.text),
  };
}

/**
 * The clock moving on. Closes the open session once the visitor has been quiet for the idle
 * limit, ending it at their last activity, or splits it at 15 minutes; either way it's
 * "uploaded", which is the only time the status bar total changes.
 */
export function demoTick(state: DemoState, now: number, deps: DemoDeps): DemoState {
  if (!state.open) return state;
  const idle = now - state.lastMs > DEMO_IDLE_MS;
  const full = demoSeconds(state.startMs, now) >= MAX_SECONDS;
  if (!idle && !full) return state;

  const end = idle ? state.lastMs : now;
  const payload: DemoPayload = {
    id: state.id,
    startedAt: state.startedAt,
    durationSeconds: Math.max(1, demoSeconds(state.startMs, end)),
    ...lineChanges(state),
  };
  const uploaded = {
    ...state,
    totalSeconds: state.totalSeconds + payload.durationSeconds,
    uploads: state.uploads + 1,
    lastPayload: payload,
    linesAtStart: lineCount(state.text),
  };
  // A full session carries on in a new part straight away; an idle one simply ends.
  if (idle) return { ...uploaded, open: false };
  return {
    ...uploaded,
    startMs: now,
    lastMs: now,
    id: deps.newId(),
    startedAt: deps.stamp(now),
  };
}

/** Everything the demo shows, worked out from its state at `now`. */
export function demoView(state: DemoState, now: number) {
  const liveSeconds = state.open ? demoSeconds(state.startMs, Math.min(now, state.lastMs)) : 0;
  const payload: DemoPayload | null = state.open
    ? {
        id: state.id,
        startedAt: state.startedAt,
        durationSeconds: liveSeconds,
        ...lineChanges(state),
      }
    : state.lastPayload;

  const added = payload?.linesAdded ?? 0;
  // What Ember says, and what she says when poked, in a different mood so a poke shows.
  let ember: EmberLine = {
    mood: "happy",
    text: "Click into the editor and type anything. I'll keep the clock.",
  };
  let poke: EmberLine = { mood: "party", text: "Ha, that tickles. Now type something." };
  if (state.open && added >= 5) {
    ember = { mood: "shades", text: "Five new lines already. Show-off. Still counting." };
    poke = { mood: "party", text: "Five lines and a poke? Show-off." };
  } else if (state.open) {
    ember = { mood: "focus", text: "You're typing, so the session is open. Every second counts." };
    poke = { mood: "shades", text: "Hey! I'm working here. Keep typing." };
  } else if (state.lastPayload) {
    ember = {
      mood: "sleep",
      text: `Quiet for two minutes, so I closed the session at your last keystroke. ${formatMinutes(state.lastPayload.durationSeconds)} uploaded.`,
    };
    poke = { mood: "happy", text: "I'm up, I'm up. Type again and I'll start a new session." };
  }

  const phase = state.open
    ? "Session open"
    : state.uploads > 0
      ? `Uploaded ${state.uploads === 1 ? "1 session" : `${state.uploads} sessions`}`
      : "Waiting for you to type";

  return {
    phase,
    tone: state.open ? "open" : state.uploads > 0 ? "uploaded" : "waiting",
    counted: `${formatMinutes(state.open ? liveSeconds : (state.lastPayload?.durationSeconds ?? 0))} counted`,
    status: formatMinutes(state.totalSeconds),
    payload,
    ember,
    poke,
  } as const;
}

/** "2h 14m", "5m", "0m": minutes only, like the extension's status bar. */
export function formatMinutes(seconds: number): string {
  const m = Math.floor(seconds / 60);
  return m >= 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${m}m`;
}

/** A local ISO time with its offset, like the extension sends: 2026-12-03T10:15:00+01:00. */
export function localStamp(ms: number): string {
  const d = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, "0");
  const off = -d.getTimezoneOffset();
  const sign = off >= 0 ? "+" : "-";
  const abs = Math.abs(off);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}${sign}${pad(Math.floor(abs / 60))}:${pad(abs % 60)}`;
}

/** A session id like the extension's UUIDs, shortened for the panel. */
export function demoId(): string {
  const hex = () =>
    Math.floor(Math.random() * 0xffff)
      .toString(16)
      .padStart(4, "0");
  return `${hex()}${hex()}…${hex()}`;
}
