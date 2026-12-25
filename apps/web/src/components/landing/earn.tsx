import { cx } from "@/lib/cx";
import { Ember } from "../ember";
import { Avatar, Card, LedPanel } from "../ui";

/** Badge artwork in public/brand/, at the sizes that show the streak ladder growing. */
const STREAK_LADDER = [
  { file: "badge-spark", label: "Spark, a 3-day streak", size: 54, rotate: "-rotate-[5deg]" },
  { file: "badge-kindling", label: "Kindling, a 7-day streak", size: 64, rotate: "rotate-[4deg]" },
  { file: "badge-bonfire", label: "Bonfire, a 30-day streak", size: 76, rotate: "-rotate-[3deg]" },
  {
    file: "badge-centurion",
    label: "Centurion, a 100-day streak",
    size: 88,
    rotate: "rotate-[5deg]",
  },
];
const OTHER_BADGES = [
  { file: "badge-branching-out", label: "Branching out, 10 hours coded", rotate: "rotate-[4deg]" },
  { file: "badge-night-owl", label: "Night owl", rotate: "-rotate-[4deg]" },
];

/** Sample rows, one per row style. Made-up people; row styles are presets only. */
const STYLED = [
  {
    name: "ada",
    title: "Top-10 regular",
    style: "Gold",
    cls: "row-gold",
    pins: ["badge-centurion", "badge-branching-out"],
  },
  {
    name: "linus",
    title: "Night owl",
    style: "Night",
    cls: "row-night",
    pins: ["badge-night-owl"],
  },
  {
    name: "demo",
    title: "Streak keeper",
    style: "Ember",
    cls: "row-ember",
    pins: ["badge-bonfire", "badge-kindling"],
  },
  { name: "grace", title: "", style: "Pixel", cls: "row-pixel", pins: ["badge-branching-out"] },
  { name: "you", title: "First-hour club", style: "Neon", cls: "row-neon", pins: ["badge-spark"] },
];

function Badge({
  file,
  label,
  size,
  rotate,
}: {
  file: string;
  label: string;
  size: number;
  rotate: string;
}) {
  return (
    // biome-ignore lint/performance/noImgElement: small SVG artwork
    <img
      src={`/brand/${file}.svg`}
      alt={label}
      width={size}
      height={size}
      className={cx(
        "sticker h-auto min-w-0 max-w-full shrink transition-transform duration-150 hover:scale-110 hover:rotate-0 motion-reduce:transition-none",
        rotate,
      )}
    />
  );
}

const lift =
  "transition-transform duration-150 hover:-translate-y-0.5 motion-reduce:transition-none";

/**
 * Badges, row styles and the friends board. ForkYou launches with all three, so it shows them as
 * they'll be.
 */
export function Earn() {
  return (
    <section aria-labelledby="earn-h" className="flex flex-col gap-7">
      <div className="flex flex-wrap items-center gap-3.5">
        <h2
          id="earn-h"
          className="font-display text-[clamp(34px,4.5vw,52px)] leading-none font-extrabold tracking-[-0.03em]"
        >
          Show off what you <span className="font-serif font-normal text-accent italic">earn.</span>
        </h2>
      </div>

      <div className="grid gap-5 lg:grid-cols-3">
        <Card className={cx("flex flex-col gap-4", lift)}>
          <h3 className="font-display text-2xl font-extrabold tracking-[-0.02em]">
            Badges that grow with you
          </h3>
          {/* The ladder shrinks to fit a phone-narrow card rather than spill past it. */}
          <div className="flex min-w-0 items-end gap-1">
            {STREAK_LADDER.map((b) => (
              <Badge key={b.file} {...b} />
            ))}
          </div>
          <div className="flex items-center gap-1.5">
            {OTHER_BADGES.map((b) => (
              <Badge key={b.file} {...b} size={56} />
            ))}
          </div>
          <p className="text-[15px] leading-relaxed text-muted">
            Streaks grow from a spark to Ember wearing a crown. Hours grow a tree that branches like
            your git history. Moments like Night owl are pins.
          </p>
        </Card>

        <LedPanel className={cx("flex flex-col gap-2 rounded-card p-6 max-[359px]:px-3.5", lift)}>
          <h3 className="mb-2 font-display text-2xl font-extrabold tracking-[-0.02em]">
            Make your row yours
          </h3>
          <ul className="m-0 flex list-none flex-col gap-2 p-0">
            {STYLED.map((r) => (
              <li
                key={r.name}
                className={cx(
                  "grid grid-cols-[28px_minmax(0,1fr)_auto_52px] items-center gap-2.5 rounded-xl px-3 py-2 max-[359px]:grid-cols-[24px_minmax(0,1fr)_auto_40px] max-[359px]:gap-1.5 max-[359px]:px-2",
                  r.cls,
                )}
              >
                <Avatar src={null} name={r.name} size={28} />
                <span className="flex min-w-0 flex-col">
                  <span
                    className={cx(
                      "truncate font-bold text-(--row-name)",
                      r.style === "Pixel" ? "font-pixel text-lg" : "text-[15px]",
                    )}
                  >
                    {r.name}
                  </span>
                  {r.title && (
                    <span className="truncate text-[11px] text-(--row-title)">{r.title}</span>
                  )}
                </span>
                <span className="flex gap-0.5">
                  {r.pins.map((p) => (
                    // biome-ignore lint/performance/noImgElement: small SVG artwork
                    <img key={p} src={`/brand/${p}.svg`} alt="" width={26} height={26} />
                  ))}
                </span>
                <span className="text-right text-xs text-(--row-title)">{r.style}</span>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-sm text-led-fg/70">
            Row styles and titles you unlock with badges, plus three badges pinned by your name.
            Presets only, never part of your rank.
          </p>
        </LedPanel>

        <Card className={cx("flex flex-col gap-4", lift)}>
          <h3 className="font-display text-2xl font-extrabold tracking-[-0.02em]">
            Race your friends
          </h3>
          <div aria-hidden className="flex self-start rounded-full bg-surface-2 p-1">
            <span className="rounded-full px-3.5 py-1.5 text-sm text-muted">Everyone</span>
            <span className="rounded-full bg-fg px-3.5 py-1.5 text-sm font-semibold text-bg">
              Friends
            </span>
          </div>
          <p className="font-display text-2xl font-bold tracking-[-0.02em] text-accent tabular-nums">
            2nd of 5, 1h 18m behind ada
          </p>
          <p className="text-[15px] leading-relaxed text-muted">
            Race the people you know on a board of your own. Friends are mutual, so nobody's on it
            without saying yes.
          </p>
          <Ember
            size={64}
            label="Ember"
            lines={[{ mood: "focus", text: "1h 18m to pass ada. Get her." }]}
            className="mt-auto"
          />
        </Card>
      </div>
    </section>
  );
}
