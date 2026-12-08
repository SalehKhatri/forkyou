import type { MeBadgesResponse } from "@forkyou/shared";
import type { ReactNode } from "react";
import { badgeArt, earnedMessage, nextBadge, shelf } from "@/lib/badges";
import { cx } from "@/lib/cx";
import { Card, Notice, ProgressBar, Skeleton, Toast } from "../ui";
import type { Unseen } from "./use-my-badges";

/** Each sticker leans a little, never two neighbours the same way (docs/brand.md → Badges). */
const TILTS = [
  "-rotate-[5deg]",
  "rotate-[4deg]",
  "rotate-[5deg]",
  "-rotate-[4deg]",
  "-rotate-[3deg]",
];

/** A one-tier pin or tier I is drawn at this size; mounted tiers a third larger. */
const PIN = 60;

/**
 * Your badges on the profile (ADR 0014): every badge, earned ones in colour at their highest tier,
 * the rest greyed out with your progress, and the one you're closest to next. `data` is null while
 * it loads.
 */
export function BadgesCard({
  data,
  error,
  aside,
}: {
  data: MeBadgesResponse | null;
  error: string | null;
  /** Shown beside the badges on wide screens: "Your row on the board" on the profile. */
  aside?: ReactNode;
}) {
  const items = data ? shelf(data) : null;
  const next = data ? nextBadge(data) : null;
  const earned = items?.filter((b) => b.tier > 0).length ?? 0;

  return (
    <Card
      className={cx(
        "grid gap-x-9 gap-y-8 p-6.5",
        aside !== undefined && "lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]",
      )}
    >
      <section aria-labelledby="badges-title" className="flex min-w-0 flex-col gap-4">
        <div className="flex items-center gap-3">
          <h2 id="badges-title" className="font-display text-2xl font-extrabold tracking-[-0.02em]">
            Badges
          </h2>
          {items && (
            <span className="ml-auto text-sm text-muted">
              {earned} of {items.length} earned
            </span>
          )}
        </div>

        {error && (
          <Notice tone="danger" role="alert">
            Your badges didn't load: {error}
          </Notice>
        )}
        {items ? (
          <ul
            aria-label="Your badges"
            className="m-0 grid list-none grid-cols-[repeat(auto-fill,minmax(88px,1fr))] gap-x-2 gap-y-4 p-0"
          >
            {items.map((b, i) => (
              <li key={b.badge} className="flex flex-col items-center gap-1.5 text-center">
                {/* The grey goes on the wrapper: the sticker's own filter is its drop shadow. */}
                <span
                  className={cx(
                    "grid size-20 place-items-center",
                    b.tier === 0 && "opacity-45 grayscale",
                  )}
                >
                  <span
                    className={cx(
                      "relative transition-transform duration-200 hover:scale-108 motion-reduce:transition-none",
                      TILTS[i % TILTS.length],
                    )}
                  >
                    {/* biome-ignore lint/performance/noImgElement: small SVG artwork */}
                    <img
                      src={b.src}
                      alt={b.label}
                      width={Math.round(PIN * b.scale)}
                      height={Math.round(PIN * b.scale)}
                      className="sticker"
                    />
                    {/* Where the artwork's own count tags sit, in the same ink and amber. */}
                    {b.yearTag && (
                      <span
                        aria-hidden="true"
                        className="absolute top-[67%] left-1/2 -translate-x-1/2 rounded-full border-2 border-sticker-edge bg-led px-1 py-px font-pixel text-[9px] leading-none text-win"
                      >
                        {b.yearTag}
                      </span>
                    )}
                  </span>
                </span>
                <span aria-hidden="true" className="text-[13px] leading-tight font-semibold">
                  {b.name}
                </span>
                <span
                  aria-hidden="true"
                  className={cx(
                    "text-xs tabular-nums",
                    b.tier > 0
                      ? "text-accent"
                      : b.badge === next?.badge
                        ? "text-win-text"
                        : "text-muted",
                  )}
                >
                  {b.status}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          !error && <Skeleton className="h-52 rounded-2xl" />
        )}

        {next && (
          <div className="flex flex-col gap-2 rounded-2xl border border-win/50 bg-win-soft px-4 py-3.5">
            <div className="flex justify-between gap-3 text-[15px]">
              <strong>Next: {next.name}</strong>
              <span className="text-win-text tabular-nums">
                {Math.floor(next.value).toLocaleString("en-US")} of{" "}
                {next.next.toLocaleString("en-US")}
              </span>
            </div>
            <ProgressBar
              value={next.percent}
              tone="win"
              label={`Progress to ${next.name}`}
              className="h-2.5 bg-win/30"
            />
            <span className="text-[13px] text-win-text">{next.hint}</span>
          </div>
        )}
      </section>
      {aside}
    </Card>
  );
}

/**
 * "You earned Bonfire!" with the badge itself, once per tier (ADR 0014). Sits at the bottom of the
 * screen and leaves by itself.
 */
export function EarnedToast({ unseen, onDismiss }: { unseen: Unseen; onDismiss: () => void }) {
  const message = earnedMessage(unseen);
  const first = unseen[0];
  if (!message || !first) return null;
  const art = badgeArt(first.badge, first.tier);
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-6 z-50 flex justify-center px-4">
      <Toast
        className="pointer-events-auto"
        onDismiss={onDismiss}
        durationMs={8000}
        icon={
          // biome-ignore lint/performance/noImgElement: small SVG artwork
          <img
            src={art.src}
            alt=""
            width={Math.round(36 * art.scale)}
            height={Math.round(36 * art.scale)}
            className="-my-2"
          />
        }
      >
        <strong className="font-semibold">{message}</strong>
      </Toast>
    </div>
  );
}
