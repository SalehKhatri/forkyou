import { SAMPLE_DAYS, SAMPLE_STREAK, SAMPLE_TODAY, sampleHeatmap } from "@/lib/sample-week";
import { DayByDayPreview } from "../charts/day-by-day";
import { StreakPreview } from "../charts/streak-track";
import { WhenYouCodePreview } from "../charts/when-you-code";
import { ButtonLink } from "../ui";

/**
 * "Your week, at a glance": the profile's three charts with a made-up week, so visitors see what
 * they'll get. The charts are the profile's own components, drawn read-only.
 */
export function Week() {
  return (
    <section aria-labelledby="week-h" className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h2
          id="week-h"
          className="font-display text-[clamp(34px,4.5vw,52px)] leading-none font-extrabold tracking-[-0.03em]"
        >
          Your week, at a glance.
        </h2>
        <ButtonLink href="/dashboard">See a full profile</ButtonLink>
      </div>
      <div className="grid gap-5 lg:grid-cols-2">
        <DayByDayPreview days={SAMPLE_DAYS} today={SAMPLE_TODAY} />
        <WhenYouCodePreview heatmap={sampleHeatmap()} />
      </div>
      <StreakPreview streak={SAMPLE_STREAK} today={SAMPLE_TODAY} />
    </section>
  );
}
