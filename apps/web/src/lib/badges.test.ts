import { BADGE_IDS, BADGES, type BadgeId, type MeBadgesResponse } from "@forkyou/shared";
import { describe, expect, it } from "vitest";
import { badgeArt, earnedMessage, earnedShelf, nextBadge, shelf, tierName } from "./badges";

const AT = "2026-11-16T12:00:00.000Z";

/** A response with no badges and no progress, except what's given. */
function response(
  earned: [BadgeId, number][] = [],
  progress: Partial<Record<BadgeId, number>> = {},
): MeBadgesResponse {
  const best = new Map(earned.map(([b, t]) => [b, t]));
  return {
    earned: earned.map(([badge, tier]) => ({ badge, tier, earnedAt: AT, seen: true })),
    progress: BADGE_IDS.map((badge) => {
      const value = progress[badge] ?? 0;
      const tiers = BADGES[badge].tiers;
      const next = badge === "anniversary" ? 100 : tiers[best.get(badge) ?? 0];
      return { badge, value, next: next ?? null };
    }),
  };
}

const onShelf = (data: MeBadgesResponse, badge: BadgeId) =>
  shelf(data).find((b) => b.badge === badge);

describe("tierName", () => {
  it("adds the tier to tiered badges past the first", () => {
    expect(tierName("night-owl", 1)).toBe("Night owl");
    expect(tierName("night-owl", 3)).toBe("Night owl III");
    expect(tierName("bonfire", 1)).toBe("Bonfire");
    expect(tierName("anniversary", 2)).toBe("Anniversary, year 2");
  });
});

describe("badgeArt", () => {
  it("uses the mounted artwork for tiers II and III, drawn a third larger", () => {
    expect(badgeArt("night-owl", 1)).toEqual({ src: "/brand/badge-night-owl.svg", scale: 1 });
    expect(badgeArt("night-owl", 3)).toEqual({ src: "/brand/badge-night-owl-3.svg", scale: 4 / 3 });
  });

  it("keeps one artwork for one-tier badges and every Anniversary", () => {
    expect(badgeArt("bonfire", 1).src).toBe("/brand/badge-bonfire.svg");
    expect(badgeArt("anniversary", 4).src).toBe("/brand/badge-anniversary.svg");
  });
});

describe("shelf", () => {
  it("lists every badge in the catalogue's order", () => {
    expect(shelf(response()).map((b) => b.badge)).toEqual(BADGE_IDS);
  });

  it("shows an earned badge at its highest tier, with what it was for", () => {
    const owl = onShelf(
      response(
        [
          ["night-owl", 1],
          ["night-owl", 2],
        ],
        { "night-owl": 31 },
      ),
      "night-owl",
    );

    expect(owl).toMatchObject({
      tier: 2,
      name: "Night owl II",
      src: "/brand/badge-night-owl-2.svg",
      status: "25 nights",
      label: "Night owl II, earned: 25 nights",
    });
  });

  it("shows progress on a badge not earned yet", () => {
    const bonfire = onShelf(response([], { bonfire: 12 }), "bonfire");

    expect(bonfire).toMatchObject({
      tier: 0,
      status: "12 of 30",
      label: "Bonfire, not earned yet, 12 of 30 days",
    });
  });

  it("rounds partial hours down, so the shelf never claims an hour you haven't coded", () => {
    expect(onShelf(response([], { seedling: 0.9 }), "seedling")?.status).toBe("0 of 1");
  });

  it("tags an earned Anniversary with its year, which its artwork leaves out", () => {
    const data = response([
      ["anniversary", 1],
      ["anniversary", 2],
    ]);

    expect(onShelf(data, "anniversary")).toMatchObject({ status: "Year 2", yearTag: "2Y" });
    expect(onShelf(response(), "anniversary")?.yearTag).toBeNull();
  });

  it("names the rank badges by place", () => {
    const data = response([
      ["podium", 1],
      ["champion", 1],
    ]);

    expect(onShelf(data, "podium")?.status).toBe("Top 3");
    expect(onShelf(data, "champion")?.status).toBe("#1");
  });
});

describe("nextBadge", () => {
  it("picks the badge closest to its next tier", () => {
    const next = nextBadge(response([], { bonfire: 12, spark: 2, "deep-roots": 90 }));

    expect(next).toMatchObject({ badge: "deep-roots", name: "Deep roots", value: 90, next: 100 });
    expect(next?.percent).toBe(90);
    expect(next?.hint).toBe("10 hours to go.");
  });

  it("names the next tier of a tiered badge", () => {
    const next = nextBadge(response([["night-owl", 1]], { "night-owl": 20 }));

    expect(next).toMatchObject({ name: "Night owl II", value: 20, next: 25 });
    expect(next?.hint).toBe("5 nights to go.");
  });

  it("says a streak badge needs the whole streak, not what's left of your record", () => {
    expect(nextBadge(response([], { bonfire: 12 }))?.hint).toBe(
      "A 30-day streak earns it. Keep coding every day.",
    );
  });

  it("is null before anything has started", () => {
    expect(nextBadge(response())).toBeNull();
  });
});

describe("earnedMessage", () => {
  it("celebrates one badge by name, and counts the rest", () => {
    expect(earnedMessage([{ badge: "bonfire", tier: 1 }])).toBe("You earned Bonfire!");
    expect(
      earnedMessage([
        { badge: "night-owl", tier: 2 },
        { badge: "seedling", tier: 1 },
      ]),
    ).toBe("You earned Night owl II and 1 more!");
    expect(earnedMessage([])).toBeNull();
  });
});

describe("earnedShelf", () => {
  it("shows only earned badges, each at its tier with what it was for", () => {
    const items = earnedShelf([
      { badge: "kindling", tier: 1 },
      { badge: "night-owl", tier: 2 },
      { badge: "anniversary", tier: 2 },
    ]);

    expect(items.map((b) => [b.name, b.status, b.src])).toEqual([
      ["Kindling", "7 days", "/brand/badge-kindling.svg"],
      ["Night owl II", "25 nights", "/brand/badge-night-owl-2.svg"],
      ["Anniversary, year 2", "Year 2", "/brand/badge-anniversary.svg"],
    ]);
    expect(items[2]?.yearTag).toBe("2Y");
    expect(items[0]?.label).toBe("Kindling, earned: 7 days");
  });

  it("leaves out anything not earned, so there's never any progress on it", () => {
    expect(earnedShelf([{ badge: "bonfire", tier: 0 }])).toEqual([]);
  });
});
