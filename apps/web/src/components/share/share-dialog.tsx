"use client";

import type { ApiError } from "@forkyou/shared";
import { type ReactNode, useEffect, useState } from "react";
import { cx } from "@/lib/cx";
import {
  CARD_SIZES,
  type CardChoice,
  type CardKind,
  type CardOptions,
  type CardSize,
  type CardStyle,
  captionLinks,
  cardChoicesUrl,
  cardFileName,
  cardUrl,
} from "@/lib/share-cards";
import { Button, Checkbox, Dialog, Notice, Skeleton, TextArea } from "../ui";

/** The cards, with Ember's mood (or the flame) as each one's icon, from the Share design. */
const CARDS: { id: CardKind; name: string; hint: string; icon: string }[] = [
  { id: "week", name: "This week", hint: "Time, rank, each day", icon: "/brand/ember-shades.svg" },
  { id: "rank", name: "Rank", hint: "Your spot on the board", icon: "/brand/ember-happy.svg" },
  { id: "streak", name: "Streak", hint: "Days in a row", icon: "/brand/streak-flame.svg" },
  { id: "best", name: "Longest day", hint: "Your best this year", icon: "/brand/ember-party.svg" },
];

/** Why a card can't be made yet, said plainly. */
const UNAVAILABLE: Record<CardKind, string> = {
  week: "",
  rank: "Get on this week's board",
  streak: "Code today to start one",
  best: "Code for a day first",
};

const SIZES: { id: CardSize; name: string; hint: string }[] = [
  { id: "square", name: "Square", hint: "1080 × 1080. Instagram and LinkedIn posts." },
  { id: "story", name: "Story", hint: "1080 × 1920. Instagram and TikTok stories." },
  { id: "wide", name: "Wide", hint: "1200 × 630. X, Bluesky and Discord." },
];

const STYLES: { id: CardStyle; name: string; hint: string; swatch: string }[] = [
  { id: "scoreboard", name: "Scoreboard", hint: "The LED board", swatch: "led-matrix" },
  { id: "daylight", name: "Daylight", hint: "Light and clean", swatch: "bg-bg" },
  {
    id: "ember",
    name: "Ember",
    hint: "Warm amber",
    swatch: "bg-linear-to-br from-win to-win-deep",
  },
];

type ShareDialogProps = {
  /** The control that opens it, like the profile's Share button. */
  trigger: ReactNode;
  /** The card it opens on. */
  initialCard?: CardKind;
};

/**
 * "Share your stats" (ADR 0010): pick a card, a size and a style, and the preview is the real PNG
 * the route renders, so it's exactly what you'll post. Then download it, copy it, hand it to the
 * system share sheet, or open a post on X, LinkedIn or Bluesky with the caption filled in. Which
 * cards it offers, and their captions, come from `/share/card/options`, which reads what the image
 * is drawn from (#122).
 */
export function ShareDialog({ trigger, initialCard = "week" }: ShareDialogProps) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog
      open={open}
      onOpenChange={setOpen}
      size="lg"
      title="Share your stats"
      description="Pick a card, a size and a style. Every card ends with forkyou.dev."
      trigger={trigger}
    >
      {open && <Share initialCard={initialCard} />}
    </Dialog>
  );
}

/** The cards you can make now, from `/share/card/options`; throws with the route's message. */
async function fetchChoices(url: string): Promise<CardChoice[]> {
  const res = await fetch(url);
  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as ApiError | null;
    throw new Error(body?.error.message ?? `Request failed (${res.status})`);
  }
  return ((await res.json()) as { cards: CardChoice[] }).cards;
}

function Share({ initialCard }: { initialCard: CardKind }) {
  const [tz] = useState(() => Intl.DateTimeFormat().resolvedOptions().timeZone);
  const [choices, setChoices] = useState<{ cards: CardChoice[]; withYear: boolean } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [options, setOptions] = useState<CardOptions>({
    card: initialCard,
    size: "square",
    style: "scoreboard",
    who: true,
    languages: true,
    tz,
  });
  /** A caption the user typed, per card; otherwise the card's own. */
  const [captions, setCaptions] = useState<Partial<Record<CardKind, string>>>({});
  const set = (patch: Partial<CardOptions>) => setOptions((o) => ({ ...o, ...patch }));

  // The year is only needed for the Longest day card, and it's the heaviest stats request: asked
  // for the first time that card is picked.
  const needsYear = options.card === "best";
  const asked = choices !== null && (choices.withYear || !needsYear);
  useEffect(() => {
    if (asked) return;
    fetchChoices(cardChoicesUrl(tz, needsYear))
      .then((cards) => setChoices({ cards, withYear: needsYear }))
      .catch((e: Error) => setError(e.message));
  }, [asked, needsYear, tz]);

  if (error) {
    return (
      <Notice tone="danger" role="alert">
        Your stats didn't load: {error}
      </Notice>
    );
  }
  if (!choices) return <Skeleton className="h-120 rounded-2xl" />;

  const available = choices.cards.filter((c) => c.available).map((c) => c.kind);
  const card = available.includes(options.card) ? options.card : "week";
  const caption = captions[card] ?? choices.cards.find((c) => c.kind === card)?.caption ?? "";
  const url = cardUrl({ ...options, card });

  return (
    <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      <div className="flex min-w-0 flex-col gap-5.5">
        <fieldset className="m-0 border-0 p-0">
          <legend className="mb-2.5 text-sm font-semibold">Card</legend>
          <div className="grid grid-cols-2 gap-2.5">
            {CARDS.map((c) => {
              const can = available.includes(c.id);
              return (
                <label
                  key={c.id}
                  className={cx(
                    option,
                    "flex items-center gap-3 rounded-2xl p-3",
                    card === c.id && chosen,
                    !can && "cursor-not-allowed opacity-50",
                  )}
                >
                  <input
                    type="radio"
                    name="card"
                    className="sr-only"
                    checked={card === c.id}
                    disabled={!can}
                    onChange={() => set({ card: c.id })}
                  />
                  {/* biome-ignore lint/performance/noImgElement: small SVG sticker */}
                  <img src={c.icon} alt="" width={34} height={34} className="shrink-0" />
                  <span className="flex min-w-0 flex-col">
                    <span className="text-[15px] font-semibold">{c.name}</span>
                    <span className="text-[13px] text-muted">
                      {can ? c.hint : UNAVAILABLE[c.id]}
                    </span>
                  </span>
                </label>
              );
            })}
          </div>
        </fieldset>

        <div>
          <fieldset className="m-0 border-0 p-0">
            <legend className="mb-2.5 text-sm font-semibold">Size</legend>
            <div className="inline-flex rounded-full bg-surface-2 p-1">
              {SIZES.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  aria-pressed={options.size === s.id}
                  onClick={() => set({ size: s.id })}
                  className={cx(
                    "min-h-10 cursor-pointer rounded-full px-4 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
                    options.size === s.id ? "bg-fg text-bg" : "text-muted hover:text-fg",
                  )}
                >
                  {s.name}
                </button>
              ))}
            </div>
            <p className="m-0 mt-2 text-sm text-muted">
              {SIZES.find((s) => s.id === options.size)?.hint}
            </p>
          </fieldset>
        </div>

        <fieldset className="m-0 border-0 p-0">
          <legend className="mb-2.5 text-sm font-semibold">Style</legend>
          <div className="grid grid-cols-3 gap-2.5">
            {STYLES.map((s) => (
              <button
                key={s.id}
                type="button"
                aria-pressed={options.style === s.id}
                onClick={() => set({ style: s.id })}
                className={cx(
                  option,
                  "flex flex-col gap-2 rounded-2xl p-2.5 text-left",
                  options.style === s.id && chosen,
                )}
              >
                <span
                  aria-hidden="true"
                  className={cx("h-10 rounded-[10px] border border-border", s.swatch)}
                />
                <span className="text-[13px] font-semibold">{s.name}</span>
                <span className="text-xs text-muted">{s.hint}</span>
              </button>
            ))}
          </div>
        </fieldset>

        <div className="flex flex-col gap-3">
          <Checkbox
            label="Show my name and picture"
            checked={options.who}
            onChange={(e) => set({ who: e.target.checked })}
          />
          {card === "week" && (
            <Checkbox
              label="Show my languages"
              checked={options.languages}
              onChange={(e) => set({ languages: e.target.checked })}
            />
          )}
        </div>

        <TextArea
          label="Caption"
          hint="Posted with the image, not printed on it."
          value={caption}
          rows={3}
          onChange={(e) => setCaptions((all) => ({ ...all, [card]: e.target.value }))}
        />

        <Actions
          url={url}
          fileName={cardFileName({ card, size: options.size })}
          caption={caption}
        />
      </div>

      <Preview
        url={url}
        size={options.size}
        label={`Preview: ${CARDS.find((c) => c.id === card)?.name} card`}
      />
    </div>
  );
}

/** The real PNG, redrawn as the options change, with "Drawing your card…" while it's made. */
function Preview({ url, size, label }: { url: string; size: CardSize; label: string }) {
  const [loaded, setLoaded] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const { width, height } = CARD_SIZES[size];
  return (
    <div className="flex min-h-80 items-center justify-center rounded-[20px] bg-surface-2 p-6">
      <div
        className="relative w-full"
        style={{
          maxWidth: size === "story" ? 300 : size === "square" ? 440 : 560,
          aspectRatio: `${width} / ${height}`,
        }}
      >
        {/* biome-ignore lint/performance/noImgElement: the PNG the route renders, not a static asset */}
        <img
          key={url}
          src={url}
          alt={label}
          width={width}
          height={height}
          onLoad={() => setLoaded(url)}
          onError={() => setFailed(url)}
          className="h-full w-full rounded-[18px] shadow-panel"
        />
        {loaded !== url && failed !== url && (
          <span
            role="status"
            className="absolute inset-0 grid place-items-center rounded-[18px] bg-surface/40 text-sm font-semibold"
          >
            Drawing your card…
          </span>
        )}
        {failed === url && (
          <span
            role="alert"
            className="absolute inset-0 grid place-items-center p-6 text-center text-sm"
          >
            This card didn't draw. Try another, or again in a moment.
          </span>
        )}
      </div>
    </div>
  );
}

/** Download, copy and share the PNG; the caption links open a post to attach it to. */
function Actions({ url, fileName, caption }: { url: string; fileName: string; caption: string }) {
  const [done, setDone] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const canCopy =
    typeof window !== "undefined" && "ClipboardItem" in window && !!navigator.clipboard?.write;
  const canShare = typeof navigator !== "undefined" && typeof navigator.canShare === "function";

  const png = async () => {
    const res = await fetch(url);
    if (!res.ok) throw new Error("The card didn't draw");
    return res.blob();
  };
  async function run(what: () => Promise<void>, message: string) {
    setError(null);
    setDone(null);
    try {
      await what();
      setDone(message);
    } catch (e) {
      // Closing the share sheet without sharing isn't an error.
      if ((e as Error).name !== "AbortError") setError((e as Error).message);
    }
  }

  return (
    <div className="flex flex-col gap-3.5">
      <div className="flex flex-wrap gap-2.5">
        <Button
          variant="primary"
          onClick={() =>
            run(async () => {
              const link = document.createElement("a");
              link.href = URL.createObjectURL(await png());
              link.download = fileName;
              link.click();
              URL.revokeObjectURL(link.href);
            }, "Saved.")
          }
        >
          Download PNG
        </Button>
        {canCopy && (
          <Button
            onClick={() =>
              run(
                () => navigator.clipboard.write([new ClipboardItem({ "image/png": png() })]),
                "Copied. Paste it into your post.",
              )
            }
          >
            Copy image
          </Button>
        )}
        {canShare && (
          <Button
            onClick={() =>
              run(async () => {
                const file = new File([await png()], fileName, { type: "image/png" });
                if (!navigator.canShare({ files: [file] }))
                  throw new Error("This browser can't share images");
                await navigator.share({ files: [file], text: caption });
              }, "Shared.")
            }
          >
            Share…
          </Button>
        )}
      </div>
      <p role="status" className="m-0 text-sm text-muted empty:hidden">
        {done}
      </p>
      {error && (
        <Notice tone="danger" role="alert">
          {error}
        </Notice>
      )}
      <p className="m-0 flex flex-wrap items-center gap-x-3.5 gap-y-2 border-t border-border pt-4 text-sm">
        <span className="text-muted">Post the caption on</span>
        {captionLinks(caption).map((l) => (
          <a
            key={l.name}
            href={l.href}
            target="_blank"
            rel="noopener noreferrer"
            className="font-semibold text-accent hover:text-accent-hover"
          >
            {l.name}
          </a>
        ))}
        <span className="text-muted">then attach the image.</span>
      </p>
    </div>
  );
}

const option =
  "cursor-pointer border border-border bg-surface text-fg transition-colors hover:border-field has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent motion-reduce:transition-none";
const chosen = "border-accent ring-2 ring-accent";
