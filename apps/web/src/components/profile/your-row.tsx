"use client";

import {
  type BadgeId,
  type LeaderboardEntry,
  type MeResponse,
  publicRow,
  type RowStyle,
  type RowUpdate,
  type TitleId,
} from "@forkyou/shared";
import { useState } from "react";
import { api } from "@/lib/api.client";
import { badgeArt } from "@/lib/badges";
import { cx } from "@/lib/cx";
import {
  describeRow,
  list,
  type Option,
  pinOptions,
  previewRows,
  styleOptions,
  titleOptions,
} from "@/lib/row-editor";
import { BoardRow, type BoardRowEntry, STYLE_CLASS } from "../board/board-row";
import { RowPreview } from "../board/row-preview";
import { Button, Dialog, DialogClose, LedPanel, Notice } from "../ui";

type Row = MeResponse["row"];

type YourRowProps = {
  me: Pick<MeResponse, "username" | "avatarUrl" | "row" | "showMomentBadges" | "presenceLanguage">;
  /** Your entry on this week's board, or null when you're not on it. */
  entry: LeaderboardEntry | null;
  /** This week's board, for the preview around you. */
  board: LeaderboardEntry[];
  /** Your best tier of each badge; null while your badges load. */
  tiers: ReadonlyMap<BadgeId, number> | null;
};

/**
 * "Your row on the board" (ADR 0015): your row as everyone sees it, what that is in words, and
 * "Customise your row", which opens the editor.
 */
export function YourRow({ me, entry, board, tiers }: YourRowProps) {
  const [row, setRow] = useState<Row>(me.row);
  const [open, setOpen] = useState(false);
  const shown = publicRow(
    { rowStyle: row.style, title: row.title, pinnedBadges: row.pinnedBadges },
    me.showMomentBadges,
    tiers ?? new Map(),
  );
  const mine: BoardRowEntry = {
    ...(entry ?? {
      rank: null,
      totalSeconds: null,
      username: me.username,
      avatarUrl: me.avatarUrl,
      // Off this week's board: the language your editor last reported, as your row will show.
      topLanguage: me.presenceLanguage,
      online: false,
    }),
    ...shown,
  };

  return (
    <section aria-labelledby="your-row-title" className="flex min-w-0 flex-col gap-3.5">
      <h2 id="your-row-title" className="font-display text-2xl font-extrabold tracking-[-0.02em]">
        Your row on the board
      </h2>
      <RowPreview entry={mine} />
      <p className="m-0 text-[15px] leading-normal text-muted">{describeRow(shown, row)}</p>
      <Dialog
        open={open}
        onOpenChange={setOpen}
        size="lg"
        title="Make your row yours"
        description="Pick a row style your badges unlocked, a title you've earned and up to three badges to pin. Presets only, and none of it changes your rank."
        trigger={
          <Button variant="primary" className="self-start" disabled={!tiers}>
            Customise your row
          </Button>
        }
      >
        {tiers && (
          <RowEditor
            initial={row}
            showMoments={me.showMomentBadges}
            tiers={tiers}
            you={mine}
            board={board}
            onSaved={(saved) => {
              setRow(saved);
              setOpen(false);
            }}
          />
        )}
      </Dialog>
    </section>
  );
}

type EditorProps = {
  initial: Row;
  showMoments: boolean;
  tiers: ReadonlyMap<BadgeId, number>;
  you: BoardRowEntry;
  board: LeaderboardEntry[];
  onSaved: (row: Row) => void;
};

/** The round 8 editor: the choices on one side, your row updating live among others on the other. */
function RowEditor({ initial, showMoments, tiers, you, board, onSaved }: EditorProps) {
  const [style, setStyle] = useState<RowStyle>(initial.style);
  const [title, setTitle] = useState<TitleId | null>(initial.title);
  const [pins, setPins] = useState<BadgeId[]>(initial.pinnedBadges);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const draft = publicRow({ rowStyle: style, title, pinnedBadges: pins }, showMoments, tiers);
  const { rows, youIndex } = previewRows(board, { ...you, ...draft });
  const pinChoices = pinOptions(tiers, showMoments, pins);
  const hiddenPins = pinChoices.filter((p) => p.hidden).map((p) => p.label);

  async function save() {
    setBusy(true);
    setError(null);
    try {
      const body: RowUpdate = { style, title, pinnedBadges: pins };
      const me = await api<MeResponse>("/v1/me/row", {
        method: "PATCH",
        body: JSON.stringify(body),
      });
      onSaved(me.row);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[1.25fr_1fr]">
      <LedPanel className="flex flex-col gap-1.5 rounded-[22px] p-4">
        <div className="mb-2 flex items-center justify-between gap-3 px-1">
          <h3 className="font-pixel text-xl tracking-[0.06em] text-led-accent glow-accent">
            THIS WEEK
          </h3>
          <span className="text-[13px] text-led-muted">Preview, updates as you pick</span>
        </div>
        <ol aria-label="Preview of your row" className="m-0 flex list-none flex-col gap-1 p-0">
          {rows.map((r, i) => (
            <li key={r.username}>
              <BoardRow entry={r} you={i === youIndex} peek={false} anchor={false} />
            </li>
          ))}
        </ol>
      </LedPanel>

      <div className="flex flex-col gap-5.5">
        <fieldset className="m-0 flex flex-col gap-2.5 border-0 p-0">
          <legend className="mb-2.5 text-sm font-semibold">Row style</legend>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
            {styleOptions(tiers, showMoments, initial.style).map((o) => (
              <button
                key={o.id}
                type="button"
                aria-pressed={style === o.id}
                disabled={o.locked !== null}
                onClick={() => setStyle(o.id)}
                className={cx(
                  choice,
                  "flex flex-col gap-2 rounded-2xl p-2.5 text-left",
                  style === o.id && chosen,
                )}
              >
                {/* The board under the swatch, so translucent styles like Neon look as they do there. */}
                <span aria-hidden="true" className="flex rounded-[9px] bg-led">
                  <span
                    className={cx(
                      "flex h-7.5 flex-1 items-center rounded-[9px] border px-2.5 text-[13px] font-bold",
                      o.id === "plain" ? "border-led-line text-led-fg" : STYLE_CLASS[o.id],
                      o.id !== "plain" && "text-(--row-name)",
                      o.id === "pixel" && "font-pixel font-normal",
                    )}
                  >
                    you
                  </span>
                </span>
                <span className="text-[13px] font-semibold">{o.label}</span>
                <Note option={o} />
              </button>
            ))}
          </div>
        </fieldset>

        <fieldset className="m-0 flex flex-col border-0 p-0">
          <legend className="mb-2.5 text-sm font-semibold">Title</legend>
          <div className="flex flex-wrap gap-2">
            <Chip pressed={title === null} onClick={() => setTitle(null)}>
              No title
            </Chip>
            {titleOptions(tiers, showMoments, initial.title).map((o) => (
              <Chip
                key={o.id}
                pressed={title === o.id}
                locked={o.locked}
                onClick={() => setTitle(o.id)}
              >
                {o.label}
              </Chip>
            ))}
          </div>
        </fieldset>

        <fieldset className="m-0 flex flex-col border-0 p-0">
          <legend className="mb-2.5 text-sm font-semibold">
            Pinned badges · {pins.length} of 3
          </legend>
          {pinChoices.length === 0 ? (
            <p className="m-0 text-sm text-muted">Earn a badge to pin it here.</p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {pinChoices.map((p) => {
                const art = badgeArt(p.badge, p.tier);
                return (
                  <Chip
                    key={p.badge}
                    pressed={p.pinned}
                    locked={p.locked}
                    onClick={() =>
                      setPins((all) =>
                        all.includes(p.badge)
                          ? all.filter((b) => b !== p.badge)
                          : [...all, p.badge],
                      )
                    }
                  >
                    {/* biome-ignore lint/performance/noImgElement: small SVG artwork */}
                    <img
                      src={art.src}
                      alt=""
                      width={Math.round(24 * art.scale)}
                      height={Math.round(24 * art.scale)}
                      className="-my-1"
                    />
                    {p.label}
                  </Chip>
                );
              })}
            </div>
          )}
          <p className="m-0 mt-2 text-xs text-muted">
            Only badges you've earned, each at your best tier. Unpin one to pin another.
          </p>
          {hiddenPins.length > 0 && (
            <p className="m-0 mt-1 text-xs text-muted">
              {list(hiddenPins)} {hiddenPins.length === 1 ? "stays" : "stay"} pinned, but no one
              sees {hiddenPins.length === 1 ? "it" : "them"} while your moment badges are hidden.
            </p>
          )}
        </fieldset>

        {error && (
          <Notice tone="danger" role="alert">
            {error}
          </Notice>
        )}
        <div className="flex justify-end gap-2.5">
          <DialogClose asChild>
            <Button variant="quiet">Cancel</Button>
          </DialogClose>
          <Button variant="primary" busy={busy} onClick={save}>
            Save your row
          </Button>
        </div>
      </div>
    </div>
  );
}

/** Choices share one look: a light outline, the accent ring when picked, dimmed when locked. */
const choice =
  "cursor-pointer border border-border bg-surface text-fg transition-colors hover:border-field focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:border-border motion-reduce:transition-none";
const chosen = "border-accent ring-2 ring-accent";

function Note({ option }: { option: Option<string> }) {
  return (
    <span className="inline-flex items-center gap-1 text-[11px] text-muted">
      {option.locked && <Lock />}
      {option.note}
    </span>
  );
}

function Chip({
  pressed,
  locked = null,
  onClick,
  children,
}: {
  pressed: boolean;
  locked?: string | null;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      disabled={locked !== null}
      title={locked ?? undefined}
      onClick={onClick}
      className={cx(
        choice,
        "relative inline-flex min-h-10 items-center gap-2 rounded-full px-3.5 text-sm font-medium",
        pressed && chosen,
      )}
    >
      {/* In the corner, so locking a chip never changes its width and the row doesn't reflow. */}
      {locked && (
        <span className="absolute -top-1.5 -right-1 grid size-5 place-items-center rounded-full border border-border bg-surface text-muted">
          <Lock />
        </span>
      )}
      {children}
      {locked && <span className="sr-only">, locked: {locked}</span>}
    </button>
  );
}

function Lock() {
  return (
    <svg aria-hidden="true" width="11" height="11" viewBox="0 0 24 24" className="shrink-0">
      <rect x="5" y="11" width="14" height="10" rx="2.5" fill="currentColor" />
      <path d="M8 11V8a4 4 0 0 1 8 0v3" fill="none" stroke="currentColor" strokeWidth="2.4" />
    </svg>
  );
}
