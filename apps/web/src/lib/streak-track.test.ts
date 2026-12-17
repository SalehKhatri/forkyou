import { describe, expect, it } from "vitest";
import { buildPublicStreakTrack, buildStreakTrack } from "./streak-track";

const TODAY = "2026-11-20";

function states(track: ReturnType<typeof buildStreakTrack>): string {
  const short = { lit: "L", ghost: "g", record: "R", off: "." } as const;
  return track.slots.map((s) => short[s.state]).join("");
}

describe("buildStreakTrack", () => {
  it("lights the streak and races a ghost run to the record", () => {
    const track = buildStreakTrack({ current: 12, longest: 19 }, true, TODAY);
    expect(states(track)).toBe("LLLLLLLLLLLLggggggR...........");
    expect(track.daysPerSlot).toBe(1);
    expect(track.todaySlot).toBe(11);
    expect(track.ticks.map((t) => t.day)).toEqual([1, 5, 10, 15, 20, 25, 30]);
    expect(track.started).toBe("Mon 9 Nov");
    expect(track.next).toBe("Code any time tomorrow to make it 13.");
    expect(track.ember).toEqual({ mood: "party", text: "8 more days and you beat your record." });
    expect(track.label).toBe(
      "A 12-day streak. Your record, 19 days, is marked on the track 7 days ahead.",
    );
  });

  it("counts a streak that ended yesterday, with today still to come", () => {
    const track = buildStreakTrack({ current: 12, longest: 19 }, false, TODAY);
    expect(track.started).toBe("Sun 8 Nov");
    expect(track.next).toBe("Code today to make it 13.");
  });

  it("puts the record on today's slot when you're on it", () => {
    const track = buildStreakTrack({ current: 6, longest: 6 }, true, TODAY);
    expect(states(track)).toBe("LLLLLR..............");
    expect(track.ember).toEqual({
      mood: "shades",
      text: "This is your record. Every day from here sets a new one.",
    });
    expect(track.label).toBe("A 6-day streak, your record.");
  });

  it("counts the days to beat the record, not just match it", () => {
    expect(buildStreakTrack({ current: 4, longest: 5 }, true, TODAY).ember.text).toBe(
      "2 more days and you beat your record.",
    );
  });

  it("keeps the track at least 10 days long", () => {
    expect(buildStreakTrack({ current: 1, longest: 1 }, true, TODAY).slots).toHaveLength(10);
  });

  it("shows only the record when the streak has ended", () => {
    const track = buildStreakTrack({ current: 0, longest: 5 }, false, TODAY);
    expect(states(track)).toBe("ggggR.....");
    expect(track.todaySlot).toBe(0);
    expect(track.started).toBeNull();
    expect(track.next).toBe("Code today to start one.");
    expect(track.ember).toEqual({
      mood: "sleep",
      text: "Your record is 5 days. Code today to start the next run.",
    });
  });

  it("starts empty for someone with no streak at all", () => {
    const track = buildStreakTrack({ current: 0, longest: 0 }, false, TODAY);
    expect(states(track)).toBe("..........");
    expect(track.ember).toEqual({
      mood: "sleep",
      text: "No streak yet. Code any day to light the first flame.",
    });
    expect(track.label).toBe("No streak yet.");
  });

  it("folds long streaks into slots of several days", () => {
    const track = buildStreakTrack({ current: 120, longest: 200 }, true, TODAY);
    expect(track.daysPerSlot).toBe(10);
    expect(states(track)).toBe("LLLLLLLLLLLLgggggggR.");
    expect(track.ticks).toEqual([
      { slot: 0, day: 1 },
      { slot: 4, day: 50 },
      { slot: 9, day: 100 },
      { slot: 14, day: 150 },
      { slot: 19, day: 200 },
    ]);
  });
});

describe("buildPublicStreakTrack", () => {
  it("lights one flame per day, on a track to the next ten, with no record pill or ghost run", () => {
    const track = buildPublicStreakTrack(6, "ada");

    expect(track.slots).toHaveLength(10);
    expect(track.slots.filter((s) => s.state === "lit")).toHaveLength(6);
    expect(track.slots.some((s) => s.state === "record" || s.state === "ghost")).toBe(false);
    expect(track.todaySlot).toBe(5);
    expect(track.label).toBe("ada has coded 6 days in a row.");
  });

  it("always leaves room past the streak, so a round number isn't a full track", () => {
    const track = buildPublicStreakTrack(10, "ada");

    expect(track.slots).toHaveLength(10);
    expect(track.slots.map((s) => s.day)).toEqual([2, 4, 6, 8, 10, 12, 14, 16, 18, 20]);
    expect(track.slots.filter((s) => s.state === "lit")).toHaveLength(5);
  });

  it("says when there's no streak right now, with nothing lit", () => {
    const track = buildPublicStreakTrack(0, "ada");

    expect(track.slots.every((s) => s.state === "off")).toBe(true);
    expect(track.label).toBe("ada has no streak right now.");
  });

  it("groups a long streak into at most 15 slots", () => {
    const track = buildPublicStreakTrack(120, "ada");

    expect(track.slots).toHaveLength(13);
    expect(track.slots.filter((s) => s.state === "lit")).toHaveLength(12);
  });
});
