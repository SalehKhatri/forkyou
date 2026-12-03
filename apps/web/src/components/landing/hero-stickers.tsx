"use client";

import { type PointerEvent, useEffect, useState } from "react";
import { cx } from "@/lib/cx";
import { arrangeStickers, tiltToward } from "@/lib/hero-stickers";

type Sticker = {
  id: string;
  kind: "badge" | "chip";
  /** Too wide for the spot beside Ember. */
  wide?: boolean;
  float: "float-slow" | "float-mid" | "float-fast";
  content: React.ReactNode;
};

const chip =
  "inline-flex items-center gap-2 rounded-full border-[3px] border-sticker-edge px-4 py-2.5 text-[15px] font-bold whitespace-nowrap";

/** The hero's stickers, from the design: the moments ForkYou is about. Decorative only. */
const STICKERS: Sticker[] = [
  {
    id: "kindling",
    kind: "badge",
    float: "float-slow",
    content: (
      // biome-ignore lint/performance/noImgElement: a small SVG sticker
      <img src="/brand/badge-kindling.svg" alt="" width={92} height={92} />
    ),
  },
  {
    id: "owl",
    kind: "badge",
    float: "float-mid",
    content: (
      // biome-ignore lint/performance/noImgElement: a small SVG sticker
      <img src="/brand/badge-night-owl.svg" alt="" width={78} height={78} />
    ),
  },
  {
    id: "passed",
    kind: "chip",
    float: "float-mid",
    content: (
      <span className={cx(chip, "bg-led-accent text-win-fg")}>
        <svg aria-hidden width="14" height="14" viewBox="0 0 24 24">
          <path d="M12 4l8 10h-5v6H9v-6H4z" fill="currentColor" />
        </svg>
        You passed linus
      </span>
    ),
  },
  {
    id: "streak",
    kind: "chip",
    float: "float-fast",
    content: (
      <span className={cx(chip, "bg-sticker-edge text-win-fg ring-1 ring-border")}>
        {/* biome-ignore lint/performance/noImgElement: a small SVG sticker */}
        <img src="/brand/streak-flame.svg" alt="" width={20} height={20} />
        12-day streak
      </span>
    ),
  },
  {
    id: "best",
    kind: "chip",
    float: "float-slow",
    content: (
      <span className={cx(chip, "bg-win font-display text-win-fg")}>
        <span className="tracking-[0.04em]">NEW BEST</span> 6h 12m
      </span>
    ),
  },
  {
    id: "idle",
    kind: "chip",
    wide: true,
    float: "float-fast",
    content: (
      <span className={cx(chip, "bg-led font-mono text-sm font-medium text-led-fg")}>
        idle time doesn't count
      </span>
    ),
  },
];

function prefersReducedMotion() {
  return (
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

/**
 * One sticker. Under the pointer it pops up, straightens and tilts towards the cursor in 3D;
 * with reduced motion it only grows a little.
 */
function StickerItem({ sticker, rotate }: { sticker: Sticker; rotate: number }) {
  const [tilt, setTilt] = useState<string | null>(null);

  function move(e: PointerEvent<HTMLSpanElement>) {
    if (prefersReducedMotion()) {
      setTilt("scale(1.08)");
      return;
    }
    const { rotateX, rotateY } = tiltToward(
      e.clientX,
      e.clientY,
      e.currentTarget.getBoundingClientRect(),
    );
    setTilt(
      `perspective(600px) rotate(${-rotate}deg) rotateX(${rotateX}deg) rotateY(${rotateY}deg) scale(1.15)`,
    );
  }

  return (
    <span className={cx("block", sticker.float)}>
      <span
        onPointerMove={move}
        onPointerLeave={() => setTilt(null)}
        style={{ transform: tilt ?? undefined }}
        className="sticker block cursor-default transition-transform duration-150 ease-out motion-reduce:transition-none"
      >
        {sticker.content}
      </span>
    </span>
  );
}

/**
 * The hero's stickers, spread over its free space. They render in a fixed arrangement on the
 * server, then move to a random one in the browser and pop in, so no two visits look the same.
 * They never cover the headline, the buttons or the board's rows, are hidden from screen readers
 * and only appear on wide screens. Place it inside the hero, which must be `relative`.
 */
export function HeroStickers() {
  const [placed, setPlaced] = useState(() => arrangeStickers(STICKERS));
  const [shown, setShown] = useState(false);

  useEffect(() => {
    setPlaced(arrangeStickers(STICKERS, Math.random));
    setShown(true);
  }, []);

  return (
    <div aria-hidden className="hidden xl:block">
      {placed.map((p) => (
        <span
          key={p.id}
          className={cx(
            "absolute z-20 w-max transition-[opacity,scale] duration-300 ease-out motion-reduce:transition-none",
            shown ? "scale-100 opacity-100" : "scale-75 opacity-0",
          )}
          style={{
            left: `${p.left}%`,
            top: `${p.top}%`,
            transform: `rotate(${p.rotate}deg) scale(${p.scale})`,
          }}
        >
          <StickerItem sticker={p} rotate={p.rotate} />
        </span>
      ))}
    </div>
  );
}
