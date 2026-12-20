"use client";

import type { BadgeId, BadgesSeen, MeBadgesResponse } from "@forkyou/shared";
import { useEffect, useState } from "react";
import { api } from "@/lib/api.client";
import { holdPageReady } from "@/lib/page-ready";

/** Tiers earned since the last visit, newest last, for the "earned" toast. */
export type Unseen = { badge: BadgeId; tier: number }[];

/**
 * Loads your badges once. Tiers not celebrated yet come back in `unseen` and are marked seen at
 * once, so each one is celebrated exactly once, even if you leave before the toast goes.
 */
export function useMyBadges() {
  const [data, setData] = useState<MeBadgesResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [unseen, setUnseen] = useState<Unseen>([]);
  // What was new on this visit, kept after the toast goes, for the share nudge.
  const [earnedNow, setEarnedNow] = useState<Unseen>([]);

  useEffect(() => {
    let cancelled = false;
    const ready = holdPageReady();
    api<MeBadgesResponse>("/v1/me/badges")
      .then((badges) => {
        if (cancelled) return;
        setData(badges);
        const fresh = badges.earned
          .filter((e) => !e.seen)
          .map(({ badge, tier }) => ({ badge, tier }));
        if (fresh.length === 0) return;
        setUnseen(fresh);
        setEarnedNow(fresh);
        const body: BadgesSeen = { tiers: fresh.slice(0, 100) };
        // If this fails, the toast shows again next visit: better twice than never.
        api("/v1/me/badges/seen", { method: "POST", body: JSON.stringify(body) }).catch(() => {});
      })
      .catch((e: Error) => {
        if (!cancelled) setError(e.message);
      })
      .finally(ready);
    return () => {
      cancelled = true;
      ready();
    };
  }, []);

  return { data, error, unseen, earnedNow, clearUnseen: () => setUnseen([]) };
}
