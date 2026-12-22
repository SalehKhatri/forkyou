import type { EmberLine } from "./ember";

export type StreakSlot = {
  /** The last day this slot stands for (1-based). */
  day: number;
  /** lit: in the current streak. ghost: the rest of your record run, to race. off: beyond it. */
  state: "lit" | "ghost" | "record" | "off";
};

export type StreakTrack = {
  slots: StreakSlot[];
  /** Days per slot: 1 up to 30 days, then a round number so the track stays about 30 wide. */
  daysPerSlot: number;
  /** The slot Ember stands over (0-based): the last lit one, or the first when there's none. */
  todaySlot: number;
  /** Day numbers under the track: 1, then every fifth slot. */
  ticks: Array<{ slot: number; day: number }>;
  /** "Code any time tomorrow to make it 13." */
  next: string;
  /** When the current streak started, "Mon 9 Nov"; null without one. */
  started: string | null;
  ember: EmberLine;
  /** For screen readers, since the track itself is a picture. */
  label: string;
};

const SLOT_SIZES = [1, 2, 5, 10, 20, 50, 100];
const MAX_SLOTS = 30;
/** The public track has no Ember over it and fits a phone without scrolling, so it's narrower. */
const MAX_PUBLIC_SLOTS = 15;
const WEEKDAY = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTH = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function daysLabel(n: number): string {
  return n === 1 ? "1 day" : `${n} days`;
}

/** "2026-11-20" minus `back` days, as "Mon 9 Nov". */
function dayBefore(today: string, back: number): string {
  const [y, m, d] = today.split("-").map(Number) as [number, number, number];
  const date = new Date(Date.UTC(y, m - 1, d - back));
  return `${WEEKDAY[date.getUTCDay()]} ${date.getUTCDate()} ${MONTH[date.getUTCMonth()]}`;
}

/**
 * The slots for a streak of `current` days on a track `days` long, at most `maxSlots` wide. With
 * `pill`, the record gets its pill: ahead of today, or on today's slot once you're on it.
 */
function trackSlots(
  current: number,
  longest: number,
  { days, maxSlots, pill }: { days: number; maxSlots: number; pill: boolean },
) {
  const daysPerSlot = SLOT_SIZES.find((size) => days / size <= maxSlots) ?? 100;
  const count = Math.ceil(days / daysPerSlot);
  const slotOf = (day: number) => Math.ceil(day / daysPerSlot) - 1;

  const lit = current > 0 ? slotOf(current) : -1;
  const record = longest > 0 ? slotOf(longest) : -1;
  const pillSlot = !pill ? -1 : longest > current ? record : lit;
  const slots = Array.from({ length: count }, (_, k): StreakSlot => {
    const day = (k + 1) * daysPerSlot;
    if (k === pillSlot) return { day, state: "record" };
    if (k <= lit) return { day, state: "lit" };
    if (k < record) return { day, state: "ghost" };
    return { day, state: "off" };
  });

  const ticks = [{ slot: 0, day: 1 }];
  for (let k = 4; k < count; k += 5) ticks.push({ slot: k, day: (k + 1) * daysPerSlot });
  return { slots, daysPerSlot, lit, ticks };
}

/**
 * Someone's streak on their public profile (ADR 0027), where only the number is public: lit
 * flames for the days in a row, on a track to the next ten, and nothing more. No record to race,
 * no start date, no "today", since which days they coded, and their longest run, stay theirs.
 */
export function buildPublicStreakTrack(
  current: number,
  username: string,
): Pick<StreakTrack, "slots" | "todaySlot" | "ticks" | "label"> {
  // Ends at the next ten past the streak: there's no record to run on to, so a short streak
  // fills most of its track instead of sitting at the start of an empty one.
  const days = Math.max(10, Math.ceil((current + 1) / 10) * 10);
  const { slots, lit, ticks } = trackSlots(current, current, {
    days,
    maxSlots: MAX_PUBLIC_SLOTS,
    pill: false,
  });
  return {
    slots,
    todaySlot: Math.max(0, lit),
    ticks,
    label:
      current === 0
        ? `${username} has no streak right now.`
        : `${username} has coded ${daysLabel(current)} in a row.`,
  };
}

/**
 * The streak track from the stats API's streak. Lit flames run to today; a ghost run continues to
 * your record, so there's something to race. `codedToday` matters because a streak still counts
 * on a day you haven't coded yet (see countStreaks in the API).
 */
export function buildStreakTrack(
  streak: { current: number; longest: number },
  codedToday: boolean,
  today: string,
): StreakTrack {
  const { current } = streak;
  const longest = Math.max(streak.longest, current);
  const days = Math.max(10, Math.ceil((longest + 5) / 10) * 10);
  const { slots, daysPerSlot, lit, ticks } = trackSlots(current, longest, {
    days,
    maxSlots: MAX_SLOTS,
    pill: true,
  });

  // The streak ends today if you've coded, otherwise yesterday, with today still to come.
  const lastDay = codedToday ? 0 : 1;
  const started = current > 0 ? dayBefore(today, lastDay + current - 1) : null;
  const next =
    current === 0
      ? "Code today to start one."
      : codedToday
        ? `Code any time tomorrow to make it ${current + 1}.`
        : `Code today to make it ${current + 1}.`;

  let ember: EmberLine;
  let label: string;
  if (longest === 0) {
    ember = { mood: "sleep", text: "No streak yet. Code any day to light the first flame." };
    label = "No streak yet.";
  } else if (current === 0) {
    ember = {
      mood: "sleep",
      text: `Your record is ${daysLabel(longest)}. Code today to start the next run.`,
    };
    label = `No streak right now. Your record is ${daysLabel(longest)}.`;
  } else if (current === longest) {
    ember = { mood: "shades", text: "This is your record. Every day from here sets a new one." };
    label = `A ${current}-day streak, your record.`;
  } else {
    // Beating the record takes one day more than matching it.
    ember = { mood: "party", text: `${longest - current + 1} more days and you beat your record.` };
    label = `A ${current}-day streak. Your record, ${daysLabel(longest)}, is marked on the track ${daysLabel(longest - current)} ahead.`;
  }

  return {
    slots,
    daysPerSlot,
    todaySlot: Math.max(0, lit),
    ticks,
    next,
    started,
    ember,
    label,
  };
}
