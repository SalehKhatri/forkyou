import { BADGE_IDS, BADGES, type BadgeId, type MeBadgesResponse } from "@forkyou/shared";

/**
 * Turns `GET /v1/me/badges` into what the Badges card and the "earned" toast show (ADR 0026).
 * Every number here comes from the API; nothing is made up.
 */

const ROMAN = ["", "", " II", " III"];

export function tierName(badge: BadgeId, tier: number): string {
  const { name, tiers } = BADGES[badge];
  if (badge === "anniversary") return tier > 1 ? `${name}, year ${tier}` : name;
  return tiers.length > 1 ? `${name}${ROMAN[tier] ?? ""}` : name;
}

/**
 * The artwork for a tier: `badge-<id>.svg` for tier I (and every one-tier badge), `-2` and `-3`
 * for the silver and gold mounts. Those two are drawn in a 160 box instead of 120, so `scale` is
 * how much larger to draw them for the pin itself to stay the same size.
 */
export function badgeArt(badge: BadgeId, tier: number): { src: string; scale: number } {
  const mounted = BADGES[badge].tiers.length > 1 && tier >= 2;
  return mounted
    ? { src: `/brand/badge-${badge}-${Math.min(tier, 3)}.svg`, scale: 4 / 3 }
    : { src: `/brand/badge-${badge}.svg`, scale: 1 };
}

const SHORT_UNIT: Record<BadgeId, [one: string, many: string]> = {
  spark: ["day", "days"],
  kindling: ["day", "days"],
  bonfire: ["day", "days"],
  centurion: ["day", "days"],
  eternal: ["day", "days"],
  seedling: ["hour", "hours"],
  "branching-out": ["hour", "hours"],
  "deep-roots": ["hour", "hours"],
  evergreen: ["hour", "hours"],
  "top-10": ["week", "weeks"],
  podium: ["week", "weeks"],
  champion: ["week", "weeks"],
  "night-owl": ["night", "nights"],
  "early-bird": ["morning", "mornings"],
  "weekend-warrior": ["weekend", "weekends"],
  marathon: ["hour day", "hour day"],
  polyglot: ["language", "languages"],
  "perfect-week": ["week", "weeks"],
  comeback: ["comeback", "comebacks"],
  anniversary: ["day", "days"],
};

const count = (badge: BadgeId, n: number) => {
  const [one, many] = SHORT_UNIT[badge];
  return `${n.toLocaleString("en-US")} ${n === 1 ? one : many}`;
};

function earnedFor(badge: BadgeId, tier: number): string {
  if (badge === "podium") return "Top 3";
  if (badge === "champion") return "#1";
  if (badge === "comeback") return "Back for 7 days";
  if (badge === "anniversary") return `Year ${tier}`;
  const threshold = BADGES[badge].tiers[tier - 1] ?? 0;
  return count(badge, threshold);
}

export type ShelfBadge = {
  badge: BadgeId;
  /** The highest tier earned, 0 if none: then the shelf shows tier I, greyed out. */
  tier: number;
  name: string;
  src: string;
  scale: number;
  /** Under the name: what it was for, or progress towards it ("12 of 30"). */
  status: string;
  /** For screen readers. */
  label: string;
  /** Anniversary's year ("2Y"), drawn on the artwork by the web because it keeps counting. */
  yearTag: string | null;
};

export function shelf(data: MeBadgesResponse): ShelfBadge[] {
  const best = new Map<BadgeId, number>();
  for (const e of data.earned) best.set(e.badge, Math.max(best.get(e.badge) ?? 0, e.tier));
  const progress = new Map(data.progress.map((p) => [p.badge, p]));

  return BADGE_IDS.map((badge) => {
    const tier = best.get(badge) ?? 0;
    const art = badgeArt(badge, Math.max(tier, 1));
    const p = progress.get(badge);
    if (tier > 0) return earnedItem(badge, tier);
    const target = p?.next ?? BADGES[badge].tiers[0] ?? 0;
    const status = `${Math.floor(p?.value ?? 0).toLocaleString("en-US")} of ${target.toLocaleString("en-US")}`;
    const name = BADGES[badge].name;
    return {
      badge,
      tier,
      name,
      ...art,
      status,
      label: `${name}, not earned yet, ${status} ${SHORT_UNIT[badge][1]}`,
      yearTag: null,
    };
  });
}

function earnedItem(badge: BadgeId, tier: number): ShelfBadge {
  const name = tierName(badge, tier);
  const status = earnedFor(badge, tier);
  const yearTag = badge === "anniversary" ? `${tier}Y` : null;
  return {
    badge,
    tier,
    name,
    ...badgeArt(badge, tier),
    status,
    label: `${name}, earned: ${status}`,
    yearTag,
  };
}

/**
 * Someone else's shelf: only what they've earned, in the API's order. Never progress: that's
 * theirs.
 */
export function earnedShelf(badges: ReadonlyArray<{ badge: BadgeId; tier: number }>): ShelfBadge[] {
  return badges.filter((b) => b.tier > 0).map((b) => earnedItem(b.badge, b.tier));
}

export type NextBadge = {
  badge: BadgeId;
  name: string;
  value: number;
  next: number;
  /** 0 to 100, for the bar. */
  percent: number;
  hint: string;
};

function hintFor(badge: BadgeId, next: number, left: number): string {
  const family = BADGES[badge].family;
  if (family === "streaks") return `A ${next}-day streak earns it. Keep coding every day.`;
  if (badge === "anniversary") return `${count(badge, left)} more this year on ForkYou.`;
  if (badge === "comeback") return "Come back after 30 days away and code 7 days in a row.";
  if (badge === "marathon") return `A ${next}-hour day earns it.`;
  if (badge === "polyglot") return `${next} languages with an hour each in one week earns it.`;
  if (family === "rank") return `${count(badge, left)} more on the weekly board.`;
  return `${count(badge, left)} to go.`;
}

/**
 * The badge closest to its next tier, for the "Next" panel: the highest share of the way there,
 * ties in catalogue order. Null when nothing has started, or everything is earned.
 */
export function nextBadge(data: MeBadgesResponse): NextBadge | null {
  const best = new Map<BadgeId, number>();
  for (const e of data.earned) best.set(e.badge, Math.max(best.get(e.badge) ?? 0, e.tier));
  let pick: NextBadge | null = null;
  for (const p of data.progress) {
    if (p.next === null || p.value <= 0 || p.value >= p.next) continue;
    const percent = (p.value / p.next) * 100;
    if (pick && percent <= pick.percent) continue;
    const tier = p.badge === "anniversary" ? (best.get(p.badge) ?? 0) + 1 : tierOf(p.badge, p.next);
    const left = Math.ceil(p.next - p.value);
    pick = {
      badge: p.badge,
      name: tierName(p.badge, tier),
      value: p.value,
      next: p.next,
      percent,
      hint: hintFor(p.badge, p.next, left),
    };
  }
  return pick;
}

const tierOf = (badge: BadgeId, threshold: number) => BADGES[badge].tiers.indexOf(threshold) + 1;

export function earnedMessage(unseen: { badge: BadgeId; tier: number }[]): string | null {
  const [first, ...rest] = unseen;
  if (!first) return null;
  const name = tierName(first.badge, first.tier);
  return rest.length === 0 ? `You earned ${name}!` : `You earned ${name} and ${rest.length} more!`;
}
