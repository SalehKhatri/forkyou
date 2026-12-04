"use client";

import { useEffect, useRef, useState } from "react";
import { cx } from "@/lib/cx";
import { EMBER_THINK_MS, type EmberLine, emberSrc, nextLineIndex } from "@/lib/ember";

function prefersReducedMotion(): boolean {
  return typeof window.matchMedia === "function"
    ? window.matchMedia("(prefers-reduced-motion: reduce)").matches
    : false;
}

type EmberProps = {
  /** What she says, in order. Build them from the user's real numbers, never invented ones. */
  lines: EmberLine[];
  /** What clicking her does, for screen readers: "Ask Ember about your rank". */
  label: string;
  /** Her size in pixels. */
  size?: number;
  /**
   * "light" for a dark background she sits on in both themes, like an LED panel. The default
   * bubble follows the theme (dark on a light page, light on a dark one).
   */
  bubble?: "default" | "light";
  /** Which side of her the bubble opens on: "left" where she stands near the right edge. */
  side?: "right" | "left";
  className?: string;
};

/**
 * The mascot with a speech bubble. Click her for her next line: she thinks ("…") for a moment,
 * hops and says it. Under reduced motion she stays still and the line simply changes. With one
 * line she's not a button, because there's nothing more to say.
 */
export function Ember({
  lines,
  label,
  size = 84,
  bubble = "default",
  side = "right",
  className,
}: EmberProps) {
  const [index, setIndex] = useState(0);
  const [thinking, setThinking] = useState(false);
  const [hops, setHops] = useState(0);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => () => clearTimeout(timer.current), []);

  const line = lines[Math.min(index, lines.length - 1)];
  if (!line) return null;

  function next() {
    if (thinking) return;
    const target = nextLineIndex(index, lines.length);
    if (prefersReducedMotion()) {
      setIndex(target);
      return;
    }
    setThinking(true);
    timer.current = setTimeout(() => {
      setIndex(target);
      setThinking(false);
      setHops((n) => n + 1);
    }, EMBER_THINK_MS);
  }

  const picture = (
    <span className={cx("block", hops > 0 && (hops % 2 ? "ember-hop-a" : "ember-hop-b"))}>
      {/* biome-ignore lint/performance/noImgElement: a small SVG sticker; next/image adds nothing */}
      <img
        src={emberSrc(line.mood)}
        alt=""
        width={size}
        height={size}
        className="sticker ember-breathe block"
      />
    </span>
  );

  return (
    <div
      className={cx(
        "flex min-w-0 items-center gap-3",
        side === "left" && "flex-row-reverse",
        className,
      )}
    >
      {lines.length > 1 ? (
        <button
          type="button"
          onClick={next}
          aria-label={label}
          className="shrink-0 cursor-pointer rounded-full focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent"
        >
          {picture}
        </button>
      ) : (
        <span className="shrink-0">{picture}</span>
      )}
      <p
        className={cx(
          "relative m-0 min-w-0 max-w-88 rounded-[18px] px-4 py-3 text-[15px] leading-normal font-medium before:absolute before:top-[18px] before:size-3 before:rotate-45 before:rounded-[2px]",
          side === "left" ? "before:-right-1.5" : "before:-left-1.5",
          bubble === "light" ? "bg-led-fg text-led before:bg-led-fg" : "bg-fg text-bg before:bg-fg",
        )}
      >
        {thinking && <span aria-hidden>…</span>}
        <span aria-live="polite">{thinking ? "" : line.text}</span>
      </p>
    </div>
  );
}
