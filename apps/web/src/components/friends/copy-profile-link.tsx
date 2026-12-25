"use client";

import { useEffect, useRef, useState } from "react";
import { cx } from "@/lib/cx";
import { Button } from "../ui";

const LABEL = { idle: "Copy your profile link", copied: "Copied", failed: "Couldn't copy" };

/** Your profile's address, to paste anywhere: how you invite someone (ADR 0030, decision 10). */
export function CopyProfileLink({ username }: { username: string }) {
  const [state, setState] = useState<keyof typeof LABEL>("idle");
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  async function copy() {
    try {
      await navigator.clipboard.writeText(
        `${window.location.origin}/u/${encodeURIComponent(username)}`,
      );
      setState("copied");
    } catch {
      setState("failed");
    }
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setState("idle"), 2000);
  }
  return (
    <Button variant="primary" onClick={() => void copy()}>
      {/* Every label in one cell, only the current one seen: the button never changes width. */}
      <span aria-live="polite" className="grid">
        {(Object.keys(LABEL) as (keyof typeof LABEL)[]).map((k) => (
          <span
            key={k}
            aria-hidden={k !== state || undefined}
            className={cx("col-start-1 row-start-1", k !== state && "invisible")}
          >
            {LABEL[k]}
          </span>
        ))}
      </span>
    </Button>
  );
}
