import { describe, expect, it } from "vitest";
import { buildHeatmap, busiestCell, findPeak, HOUR_LABELS, hourName, peakComment } from "./heatmap";

const M = 60;

/** An empty week with `seconds` set at [day, hour] pairs. */
function grid(cells: Array<[day: number, hour: number, seconds: number]>): number[][] {
  const g = Array.from({ length: 7 }, () => Array<number>(24).fill(0));
  for (const [d, h, s] of cells) {
    const row = g[d];
    if (row) row[h] = s;
  }
  return g;
}

describe("hourName and HOUR_LABELS", () => {
  it("names hours on a 12-hour clock", () => {
    expect([0, 9, 12, 14, 23, 24].map(hourName)).toEqual([
      "12 am",
      "9 am",
      "12 pm",
      "2 pm",
      "11 pm",
      "12 am",
    ]);
  });

  it("labels every third hour", () => {
    expect(HOUR_LABELS.filter(Boolean)).toEqual([
      "12am",
      "3am",
      "6am",
      "9am",
      "12pm",
      "3pm",
      "6pm",
      "9pm",
    ]);
    expect(HOUR_LABELS).toHaveLength(24);
  });
});

describe("buildHeatmap", () => {
  it("labels each cell with the day, the hour and the real total", () => {
    const cells = buildHeatmap(grid([[2, 14, 42 * M]]), "7d");
    expect(cells[2]?.[14]).toEqual({
      day: 2,
      hour: 14,
      seconds: 42 * M,
      level: 0.7,
      when: "Wednesday, 2 pm to 3 pm",
      label: "Wednesday, 2 pm to 3 pm: 42m",
    });
    expect(cells[6]?.[23]?.when).toBe("Sunday, 11 pm to 12 am");
  });

  it("shades by an average week, so a full hour is brightest in every range", () => {
    const month = buildHeatmap(grid([[0, 10, 3 * 3600]]), "30d");
    expect(month[0]?.[10]?.level).toBeCloseTo(0.7);
    expect(month[0]?.[10]?.label).toBe("Monday, 10 am to 11 am: 3h 0m");
    const year = buildHeatmap(grid([[0, 10, 400 * 3600]]), "365d");
    expect(year[0]?.[10]?.level).toBe(1);
  });

  it("treats missing rows as empty", () => {
    expect(buildHeatmap([], "7d")[3]?.[3]?.level).toBe(0);
  });
});

describe("busiestCell", () => {
  it("picks the cell with the most time", () => {
    const cells = buildHeatmap(
      grid([
        [1, 9, 20 * M],
        [4, 15, 50 * M],
        [5, 15, 50 * M],
      ]),
      "7d",
    );
    expect(busiestCell(cells)?.when).toBe("Friday, 3 pm to 4 pm");
  });

  it("finds nothing in an empty week", () => {
    expect(busiestCell(buildHeatmap(grid([]), "7d"))).toBeNull();
  });
});

describe("findPeak", () => {
  it("finds weekday afternoons for office hours", () => {
    const office = grid(
      [0, 1, 2, 3, 4].flatMap((d) =>
        [10, 11, 12, 13, 14, 15, 16, 17].map((h): [number, number, number] => [d, h, 50 * M]),
      ),
    );
    expect(findPeak(office)).toEqual({ part: "Afternoon", days: "weekday", from: 10, to: 18 });
    expect(peakComment(findPeak(office))).toEqual({
      mood: "focus",
      text: "Your peak is weekday afternoons, from 10 am to 6 pm.",
    });
  });

  it("follows a run of hours past midnight", () => {
    const owl = grid([
      [5, 22, 40 * M],
      [5, 23, 60 * M],
      [6, 0, 50 * M],
      [6, 1, 60 * M],
      [6, 2, 40 * M],
    ]);
    expect(findPeak(owl)).toEqual({ part: "Night", days: "weekend", from: 22, to: 27 });
    expect(peakComment(findPeak(owl)).text).toBe(
      "Your peak is weekend nights, from 10 pm to 3 am.",
    );
  });

  it("names no days when weekdays and weekends are close", () => {
    const even = grid([
      [0, 8, 60 * M],
      [6, 8, 30 * M],
    ]);
    expect(findPeak(even)?.days).toBeNull();
    expect(peakComment(findPeak(even)).text).toBe("Your peak is mornings, from 8 am to 9 am.");
  });

  it("has no peak without any time", () => {
    expect(findPeak(grid([]))).toBeNull();
    expect(peakComment(null)).toEqual({
      mood: "sleep",
      text: "No hours here yet. Code a little and I'll find your peak.",
    });
  });
});
