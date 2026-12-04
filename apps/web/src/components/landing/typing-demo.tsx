"use client";

import { type UIEvent, useEffect, useRef, useState } from "react";
import { cx } from "@/lib/cx";
import {
  type DemoDeps,
  type DemoState,
  demoActivity,
  demoId,
  demoTick,
  demoView,
  initialDemo,
  localStamp,
  SAMPLE_CODE,
} from "@/lib/demo-session";
import { highlight, type TokenKind } from "@/lib/highlight";
import { Ember } from "../ember";
import { LedPanel } from "../ui";

const DEPS: DemoDeps = { newId: demoId, stamp: localStamp };
/** How long the status bar's time stays highlighted after an upload. */
const FLASH_MS = 1_200;

/** VS Code's Dark+ colour for each kind of token. */
const TOKEN_COLOUR: Record<TokenKind, string> = {
  comment: "text-(--vsc-comment)",
  string: "text-(--vsc-string)",
  number: "text-(--vsc-number)",
  keyword: "text-(--vsc-keyword)",
  storage: "text-(--vsc-storage)",
  type: "text-(--vsc-type)",
  function: "text-(--vsc-function)",
  variable: "text-(--vsc-variable)",
  plain: "",
};

/** One font, size and line height for the colours underneath and the textarea on top. */
const CODE = "font-mono text-[13.5px] leading-[1.75] whitespace-pre";

function Icon({ d }: { d: string }) {
  return (
    <svg aria-hidden width="24" height="24" viewBox="0 0 24 24">
      <path d={d} fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
    </svg>
  );
}

/**
 * The editable file. The textarea's own text is transparent, and the syntax colours are drawn
 * on top of it (ignoring the pointer) and scroll with it. So the textarea handles typing,
 * selecting and pasting like a real editor, and its selection shows behind the coloured code,
 * as in VS Code.
 */
function CodeEditor({
  text,
  onEdit,
  onCursor,
}: {
  text: string;
  onEdit: (el: HTMLTextAreaElement) => void;
  onCursor: (el: HTMLTextAreaElement) => void;
}) {
  const colours = useRef<HTMLPreElement>(null);
  const gutter = useRef<HTMLDivElement>(null);

  function sync(e: UIEvent<HTMLTextAreaElement>) {
    const { scrollTop, scrollLeft } = e.currentTarget;
    if (colours.current) {
      colours.current.scrollTop = scrollTop;
      colours.current.scrollLeft = scrollLeft;
    }
    if (gutter.current) gutter.current.scrollTop = scrollTop;
  }

  const lines = text.split("\n").length;
  return (
    <div className="grid min-h-80 flex-1 grid-cols-[34px_minmax(0,1fr)] gap-x-4 pt-1.5">
      <div
        ref={gutter}
        aria-hidden
        className={cx(CODE, "overflow-hidden text-right text-(--vsc-gutter)")}
      >
        {Array.from({ length: lines }, (_, i) => i + 1).join("\n")}
      </div>
      <div className="relative min-w-0">
        <pre
          ref={colours}
          aria-hidden
          className={cx(
            CODE,
            "pointer-events-none absolute inset-0 z-10 m-0 overflow-hidden pr-4 text-(--vsc-text)",
          )}
        >
          {highlight(text).map((t, i) => (
            // Tokens have no identity of their own; their position is what they are.
            // biome-ignore lint/suspicious/noArrayIndexKey: see above
            <span key={i} className={TOKEN_COLOUR[t.kind]}>
              {t.text}
            </span>
          ))}
          {/* Keeps the last line's height when the file ends with a newline. */}
          {"\n"}
        </pre>
        <label htmlFor="demo-editor" className="sr-only">
          Edit this file to try ForkYou
        </label>
        <textarea
          id="demo-editor"
          spellCheck={false}
          autoCapitalize="off"
          autoComplete="off"
          wrap="off"
          value={text}
          onChange={(e) => onEdit(e.currentTarget)}
          onKeyUp={(e) => onCursor(e.currentTarget)}
          onClick={(e) => onCursor(e.currentTarget)}
          onScroll={sync}
          className={cx(
            CODE,
            "relative block h-full min-h-80 w-full resize-none overflow-auto border-0 bg-transparent p-0 pr-4 text-transparent caret-(--vsc-caret) outline-none selection:bg-(--vsc-selection) selection:text-transparent",
          )}
        />
      </div>
    </div>
  );
}

/**
 * The landing page's live demo: a VS Code window you can edit, the ForkYou status bar, and what
 * the extension would send. It's a simulation in the page (lib/demo-session.ts), following the
 * extension's rules on a clock 30 times fast; nothing is sent anywhere.
 */
export function TypingDemo() {
  const [state, setState] = useState<DemoState>(initialDemo);
  const [now, setNow] = useState(0);
  const [flashAt, setFlashAt] = useState(0);
  const [cursor, setCursor] = useState({ ln: 1, col: 1 });
  const uploads = useRef(0);

  useEffect(() => {
    const timer = setInterval(() => {
      const t = Date.now();
      setNow(t);
      setState((s) => demoTick(s, t, DEPS));
    }, 250);
    return () => clearInterval(timer);
  }, []);

  // Highlight the status bar's time when a session uploads, like a value that just changed.
  useEffect(() => {
    if (state.uploads > uploads.current) {
      uploads.current = state.uploads;
      setFlashAt(Date.now());
    }
  }, [state.uploads]);

  const view = demoView(state, now);
  const flashing = flashAt > 0 && now - flashAt < FLASH_MS;
  const edited = state.text !== SAMPLE_CODE;

  function moveCursor(el: HTMLTextAreaElement) {
    const before = el.value.slice(0, el.selectionStart ?? 0).split("\n");
    setCursor({ ln: before.length, col: (before.at(-1) ?? "").length + 1 });
  }

  function activity(el: HTMLTextAreaElement, text?: string) {
    moveCursor(el);
    setState((s) => demoActivity(s, Date.now(), DEPS, text));
  }

  const p = view.payload;
  return (
    <section aria-labelledby="demo-h" className="flex flex-col gap-8">
      <div className="flex max-w-2xl flex-col gap-3">
        <h2
          id="demo-h"
          className="font-display text-[clamp(34px,4.5vw,52px)] leading-none font-extrabold tracking-[-0.03em]"
        >
          Type something. Watch Ember keep{" "}
          <span className="font-serif font-normal text-accent italic">count.</span>
        </h2>
        <p className="text-lg text-muted">
          This editor works. Change anything in it and the extension opens a session. Stop, and two
          quiet minutes later it closes the session at your last keystroke and uploads it.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
        <figure
          aria-label="A VS Code window with the ForkYou extension"
          className="vsc m-0 flex min-w-0 flex-col overflow-hidden rounded-[14px] border border-(--vsc-line) bg-(--vsc-bg) font-sans shadow-panel"
        >
          <div className="relative flex h-9 items-center border-b border-(--vsc-line) bg-(--vsc-chrome) px-3">
            <span aria-hidden className="flex gap-2">
              <span className="size-3 rounded-full bg-(--vsc-close)" />
              <span className="size-3 rounded-full bg-(--vsc-minimize)" />
              <span className="size-3 rounded-full bg-(--vsc-zoom)" />
            </span>
            <span className="absolute left-1/2 flex h-6 w-[46%] min-w-44 -translate-x-1/2 items-center justify-center gap-2 rounded-md border border-(--vsc-active) bg-(--vsc-input) text-xs text-(--vsc-muted)">
              forkyou
            </span>
          </div>

          <div className="grid flex-1 grid-cols-[minmax(0,1fr)] md:grid-cols-[48px_190px_minmax(0,1fr)]">
            <div className="hidden flex-col items-center gap-5 border-r border-(--vsc-line) bg-(--vsc-chrome) pt-3.5 text-(--vsc-muted) md:flex">
              <span className="text-(--vsc-bright)">
                <Icon d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z M14 3v5h5" />
              </span>
              <Icon d="M10.5 4.5a6 6 0 1 1 0 12 6 6 0 0 1 0-12zM15 15l5 5" />
              <Icon d="M6 7.2v9.6M18 10.2c0 4-6 3-11 6.5M6 3a2 2 0 1 1 0 4 2 2 0 0 1 0-4zM6 17a2 2 0 1 1 0 4 2 2 0 0 1 0-4zM18 6a2 2 0 1 1 0 4 2 2 0 0 1 0-4z" />
              <Icon d="M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z" />
            </div>
            <div className="hidden border-r border-(--vsc-line) bg-(--vsc-chrome) text-[13px] text-(--vsc-fg) md:block">
              <p className="px-3.5 pt-2.5 pb-1.5 text-[11px] tracking-[0.04em] text-(--vsc-muted)">
                EXPLORER
              </p>
              <p className="px-2.5 py-0.5 text-[11px] font-bold">⌄ FORKYOU</p>
              <p className="py-0.5 pr-2.5 pl-5">› node_modules</p>
              <p className="py-0.5 pr-2.5 pl-5">⌄ src</p>
              <p className="bg-(--vsc-active) py-0.5 pr-2.5 pl-10 text-(--vsc-bright)">
                <span className="mr-1.5 text-[10px] font-bold text-(--vsc-ts)">TS</span>
                streak.ts
              </p>
              <p className="py-0.5 pr-2.5 pl-10">
                <span className="mr-1.5 text-[10px] font-bold text-(--vsc-ts)">TS</span>index.ts
              </p>
              <p className="py-0.5 pr-2.5 pl-5">
                <span className="mr-1.5 text-[10px] text-(--vsc-json)">{"{}"}</span>
                package.json
              </p>
            </div>

            <div className="flex min-w-0 flex-col">
              <div className="flex border-b border-(--vsc-line) bg-(--vsc-chrome)">
                <span className="inline-flex items-center gap-1.5 border-t border-(--vsc-focus) bg-(--vsc-bg) px-3.5 py-2 text-[13px] text-(--vsc-bright)">
                  <span className="text-[10px] font-bold text-(--vsc-ts)">TS</span>
                  streak.ts
                  <span aria-hidden className="ml-2 w-2 text-(--vsc-muted)">
                    {edited ? "●" : ""}
                  </span>
                </span>
              </div>
              <p className="px-4 py-1 text-xs text-(--vsc-muted)">src › streak.ts › countStreak</p>
              <CodeEditor
                text={state.text}
                onEdit={(el) => activity(el, el.value)}
                onCursor={(el) => activity(el)}
              />
            </div>
          </div>

          <div className="flex min-h-[22px] flex-wrap items-center gap-x-3.5 gap-y-0.5 border-t border-(--vsc-line) bg-(--vsc-chrome) px-2.5 text-xs text-(--vsc-fg)">
            <span>main</span>
            <span>⊗ 0 ⚠ 0</span>
            <span className="ml-auto">
              Ln {cursor.ln}, Col {cursor.col}
            </span>
            <span className="hidden sm:inline">Spaces: 2</span>
            <span className="hidden sm:inline">UTF-8</span>
            <span className="hidden sm:inline">{"{}"} TypeScript</span>
            <span
              title="ForkYou: your coding time today (updates after each upload). Click to open your dashboard."
              className={cx(
                "inline-flex items-center gap-1 rounded-[3px] px-1.5 transition-colors duration-500 motion-reduce:transition-none",
                flashing ? "bg-(--vsc-active)" : "bg-transparent",
              )}
            >
              <svg aria-hidden width="13" height="13" viewBox="0 0 16 16">
                <circle cx="8" cy="8" r="6.2" fill="none" stroke="currentColor" strokeWidth="1.4" />
                <path
                  d="M8 4.5V8l2.5 1.5"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.4"
                  strokeLinecap="round"
                />
              </svg>
              <span aria-live="polite">{view.status}</span>
            </span>
          </div>
        </figure>

        <LedPanel aria-label="What ForkYou sees" className="flex min-w-0 flex-col gap-4 p-5 sm:p-6">
          <Ember
            key={view.tone + view.ember.mood}
            size={96}
            bubble="light"
            label="Poke Ember"
            lines={[view.ember, view.poke]}
          />
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between gap-3">
              <span
                className={cx(
                  "inline-flex items-center gap-2 text-sm font-semibold",
                  view.tone === "open" && "text-online",
                  view.tone === "uploaded" && "text-led-accent",
                  view.tone === "waiting" && "text-led-fg/70",
                )}
              >
                <span
                  aria-hidden
                  className={cx(
                    "size-2.5 rounded-full bg-current",
                    view.tone === "open" && "[animation:pulse-dot_1.6s_ease-in-out_infinite]",
                  )}
                />
                {view.phase}
              </span>
              <span className="font-pixel text-lg glow-accent">{view.counted}</span>
            </div>
            <p className="text-xs text-led-fg/60">
              Demo clock: 30× fast, so 4 quiet seconds stand for the real two minutes.
            </p>
          </div>
          <pre className="m-0 overflow-x-auto rounded-2xl border border-led-fg/15 bg-led-fg/5 px-4 py-3.5 font-mono text-[13px] leading-relaxed text-led-fg">
            <code>
              {"{\n"}
              <Field name="id" value={p?.id ?? "…"} />
              <Field name="startedAt" value={p?.startedAt ?? "…"} />
              <Field name="durationSeconds" value={p?.durationSeconds ?? 0} />
              <Field name="language" value="typescript" />
              <Field name="project" value="forkyou" />
              <Field name="editor" value="vscode" />
              <Field name="linesAdded" value={p?.linesAdded ?? 0} />
              <Field name="linesRemoved" value={p?.linesRemoved ?? 0} last />
              {"}"}
            </code>
          </pre>
          <p className="text-sm leading-relaxed text-led-fg/75">
            That's everything one session sends. <code className="font-mono">project</code> is the
            folder's name, only you see it, and a setting turns it off. Sessions longer than 15
            minutes are sent in parts, and they wait on your machine if you're offline.
          </p>
        </LedPanel>
      </div>
    </section>
  );
}

function Field({
  name,
  value,
  last = false,
}: {
  name: string;
  value: string | number;
  last?: boolean;
}) {
  return (
    <>
      {"  "}
      <span className="text-led-fg/70">"{name}"</span>:{" "}
      {typeof value === "number" ? (
        <span className="text-win">{value}</span>
      ) : (
        <span className="text-led-accent">"{value}"</span>
      )}
      {last ? "\n" : ",\n"}
    </>
  );
}
