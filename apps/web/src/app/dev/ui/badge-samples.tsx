import { BADGE_IDS, BADGES, type BadgeId, type MeBadgesResponse } from "@forkyou/shared";
import { BadgesCard } from "@/components/profile/badges-card";

/** Made-up progress: a few badges earned, some tiers, the rest on the way. */
const EARNED: [BadgeId, number][] = [
  ["spark", 1],
  ["kindling", 1],
  ["seedling", 1],
  ["branching-out", 1],
  ["night-owl", 2],
  ["polyglot", 3],
  ["top-10", 1],
  ["anniversary", 1],
];
const VALUES: Partial<Record<BadgeId, number>> = {
  spark: 12,
  kindling: 12,
  bonfire: 12,
  centurion: 12,
  eternal: 12,
  seedling: 64.5,
  "branching-out": 64.5,
  "deep-roots": 64.5,
  evergreen: 64.5,
  "night-owl": 31,
  "early-bird": 2,
  marathon: 5.2,
  polyglot: 12,
  "perfect-week": 0,
  "top-10": 3,
  anniversary: 41,
};

const SAMPLE: MeBadgesResponse = {
  earned: EARNED.flatMap(([badge, tier]) =>
    Array.from({ length: tier }, (_, i) => ({
      badge,
      tier: i + 1,
      earnedAt: "2026-11-16T12:00:00.000Z",
      seen: true,
    })),
  ),
  progress: BADGE_IDS.map((badge) => {
    const value = VALUES[badge] ?? 0;
    const reached = EARNED.find(([b]) => b === badge)?.[1] ?? 0;
    const tiers = BADGES[badge].tiers;
    const next = badge === "anniversary" ? 100 : (tiers[reached] ?? null);
    return { badge, value, next };
  }),
};

/** The profile's Badges card with made-up progress, in one theme. */
export function BadgeSamples({ theme }: { theme: "light" | "dark" }) {
  return (
    <div
      data-theme={theme}
      className="flex min-w-0 flex-col gap-4 rounded-panel border border-border bg-bg p-6 text-fg"
    >
      <h2 className="font-mono text-xs text-muted uppercase">Badges, {theme}</h2>
      <BadgesCard data={SAMPLE} error={null} />
    </div>
  );
}
