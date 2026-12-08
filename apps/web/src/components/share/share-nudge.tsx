"use client";

import type { LeaderboardEntry } from "@forkyou/shared";
import { useEffect, useState } from "react";
import type { ShareNudge as Nudge } from "@/lib/share-cards";
import { Button } from "../ui";
import { ShareDialog } from "./share-dialog";

const SEEN = "forkyou.share-nudge";

/**
 * A nudge at a moment worth posting (ADR 0010): a new longest day, or a streak badge just earned.
 * Shown once: the key is remembered in this browser, so it doesn't come back on the next visit.
 */
export function ShareNudge({ nudge, entry }: { nudge: Nudge; entry: LeaderboardEntry | null }) {
  const [show, setShow] = useState(false);
  useEffect(() => {
    try {
      const seen = window.localStorage.getItem(SEEN);
      if (seen === nudge.key) return;
      window.localStorage.setItem(SEEN, nudge.key);
    } catch {
      // Storage can be off (private windows); then it simply shows on each visit that day.
    }
    setShow(true);
  }, [nudge.key]);
  if (!show) return null;

  return (
    <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-win bg-win-soft px-4 py-3">
      {/* biome-ignore lint/performance/noImgElement: a small SVG sticker */}
      <img src="/brand/ember-party.svg" alt="" width={44} height={44} className="sticker" />
      <strong className="min-w-0 flex-1 text-[15px]">{nudge.text}</strong>
      <ShareDialog
        initialCard={nudge.card}
        entry={entry}
        trigger={
          <Button size="sm" variant="primary">
            Share it
          </Button>
        }
      />
    </div>
  );
}
