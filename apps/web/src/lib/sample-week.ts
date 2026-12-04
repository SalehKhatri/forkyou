/**
 * A made-up week for showing the charts without anyone's data: the landing page and /dev/ui.
 * Fixed numbers, so every visitor sees the same thing. Never shown as someone's real stats.
 */

/** Saturday 14 to Friday 20 November 2026; Friday is "today" and Thursday the best day. */
export const SAMPLE_TODAY = "2026-11-20";

const MINUTES = [95, 18, 40, 210, 260, 372, 134];

export const SAMPLE_DAYS = MINUTES.map((m, k) => ({
  day: `2026-11-${String(14 + k).padStart(2, "0")}`,
  seconds: m * 60,
}));

export const SAMPLE_STREAK = { current: 12, longest: 19 };

/**
 * Seconds per weekday (Monday first) and hour over `weeks` weeks: workday afternoons, some
 * evenings, little at night and at weekends.
 */
export function sampleHeatmap(weeks = 1): number[][] {
  return Array.from({ length: 7 }, (_, d) =>
    Array.from({ length: 24 }, (_, h) => {
      const work = h >= 10 && h < 18 ? 1 : h >= 20 && h < 23 ? 0.5 : 0;
      const day = d >= 1 && d <= 3 ? 1 : d >= 5 ? 0.3 : 0.7;
      return Math.round(weeks * 3600 * work * day * (0.6 + 0.4 * (((d * 7 + h * 3) % 5) / 4)));
    }),
  );
}
