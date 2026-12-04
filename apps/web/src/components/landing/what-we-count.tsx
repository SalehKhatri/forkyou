import Link from "next/link";
import { cx } from "@/lib/cx";
import { Ember } from "../ember";
import { Avatar, ButtonLink, Card, LanguageLogo, LedPanel, OnlineDot } from "../ui";

const PRIVACY = "https://github.com/SalehKhatri/forkyou/blob/main/docs/extensions.md#privacy";

/*
 * Every claim here must stay true to the code: the session schema in packages/shared,
 * docs/extensions.md → Privacy and ADR 0009. Change them together.
 */

/** The fields one session sends (sessionInputSchema), with what each one means. */
const SENT = [
  { field: "id", value: '"9f3c…a21b"', means: "a random id, so a retry is never counted twice" },
  { field: "startedAt", value: '"10:15+01:00"', means: "when you started, in your time zone" },
  { field: "durationSeconds", value: "900", means: "how long, idle time already cut" },
  { field: "language", value: '"typescript"', means: "from VS Code, not the file's name" },
  {
    field: "project",
    value: '"forkyou"',
    means: "the folder's name: only you see it, and you can turn it off",
  },
  { field: "editor", value: '"vscode"', means: "which editor" },
  { field: "linesAdded", value: "12", means: "a count, never the lines themselves" },
  { field: "linesRemoved", value: "3", means: "the same" },
];

/** What never leaves the editor, as crossed-out stickers. */
const NEVER = [
  { what: "Your code", rotate: "-rotate-3" },
  { what: "File names and paths", rotate: "rotate-2" },
  { what: "Keystrokes and window titles", rotate: "-rotate-1" },
  { what: "Your email", rotate: "rotate-3" },
];

function NeverSticker({ what, rotate }: { what: string; rotate: string }) {
  return (
    <li
      className={cx(
        "sticker inline-flex w-max items-center gap-2.5 rounded-full border-[3px] border-sticker-edge bg-danger-soft py-2 pr-4 pl-2 text-[15px] font-bold text-fg shadow-[inset_0_0_0_2px_var(--danger-text)] transition-transform duration-150 hover:scale-105 hover:rotate-0 motion-reduce:transition-none",
        rotate,
      )}
    >
      <span
        aria-hidden
        className="grid size-7 place-items-center rounded-full bg-danger text-danger-fg"
      >
        <svg aria-hidden width="14" height="14" viewBox="0 0 24 24">
          <path
            d="M6 6l12 12M18 6L6 18"
            stroke="currentColor"
            strokeWidth="3.2"
            strokeLinecap="round"
          />
        </svg>
      </span>
      <span>{what}</span>
    </li>
  );
}

/** The landing page's privacy section: what one session sends, what it never does, who sees what. */
export function WhatWeCount() {
  return (
    <section id="what-we-count" aria-labelledby="count-h" className="flex flex-col gap-8">
      <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-5">
        <div className="flex max-w-3xl flex-col gap-4">
          <h2
            id="count-h"
            className="font-display text-[clamp(34px,4.5vw,52px)] leading-none font-extrabold tracking-[-0.03em]"
          >
            What we count, and what we{" "}
            <span className="font-serif font-normal text-accent italic">never see.</span>
          </h2>
          <Ember
            size={64}
            label="Ember"
            lines={[{ mood: "focus", text: "I count time. I never read your code." }]}
          />
        </div>
        <ButtonLink href={PRIVACY}>Read the privacy details</ButtonLink>
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
        <LedPanel aria-labelledby="sent-h" className="flex flex-col gap-4 p-6">
          <div className="flex items-baseline justify-between gap-3">
            <h3 id="sent-h" className="font-pixel text-lg glow-accent">
              WHAT LEAVES YOUR EDITOR
            </h3>
            <span className="font-mono text-xs text-led-fg/60">one session, all of it</span>
          </div>
          <dl className="m-0 grid gap-x-5 gap-y-2.5 font-mono text-[13px] sm:grid-cols-[auto_minmax(0,1fr)]">
            {SENT.map((s) => (
              <div key={s.field} className="contents">
                <dt className="whitespace-nowrap">
                  <span className="text-led-fg/70">{s.field}</span>{" "}
                  <span className={s.value.startsWith('"') ? "text-led-accent" : "text-win"}>
                    {s.value}
                  </span>
                </dt>
                <dd className="m-0 pb-1 font-sans text-sm text-led-fg/80 sm:pb-0">{s.means}</dd>
              </div>
            ))}
          </dl>
        </LedPanel>

        <Card aria-labelledby="never-h" className="relative flex flex-col gap-5 overflow-hidden">
          <span
            aria-hidden
            className="absolute top-5 right-5 rotate-12 rounded-md border-2 border-danger-text px-2.5 py-1 font-display text-lg font-extrabold tracking-[0.12em] text-danger-text opacity-80"
          >
            NEVER
          </span>
          <h3 id="never-h" className="text-lg font-bold">
            …and what never does
          </h3>
          <ul className="m-0 flex list-none flex-col items-start gap-3.5 p-0 pl-1">
            {NEVER.map((n) => (
              <NeverSticker key={n.what} {...n} />
            ))}
          </ul>
          <p className="text-sm text-muted">
            Sign-in only reads your public GitHub profile, so ForkYou never sees your email.
          </p>
        </Card>
      </div>

      <div className="flex flex-col gap-4">
        <h3 className="text-lg font-bold">Who sees what</h3>
        <ul className="m-0 grid list-none gap-5 p-0 md:grid-cols-3">
          <li>
            <Card className="flex h-full flex-col gap-4 transition-transform duration-150 hover:-translate-y-0.5 motion-reduce:transition-none">
              <LedPanel aria-hidden className="flex items-center gap-3 rounded-2xl px-3.5 py-3">
                <span className="font-pixel text-led-fg/70">04</span>
                <Avatar src={null} name="ada" size={26} />
                <span className="flex-1 truncate font-semibold">ada</span>
                <OnlineDot label="Coding now" />
                <LanguageLogo language="rust" size={18} />
                <span className="font-pixel glow-accent">18h 02m</span>
              </LedPanel>
              <div className="flex flex-col gap-1">
                <strong>Everyone, on the board</strong>
                <span className="text-[15px] leading-normal text-muted">
                  Your username and avatar, your time and top language this week, and, if you allow
                  them, your &ldquo;coding now&rdquo; dot and what you're coding in.
                </span>
              </div>
            </Card>
          </li>
          <li>
            <Card className="flex h-full flex-col gap-4 bg-accent-soft! transition-transform duration-150 hover:-translate-y-0.5 motion-reduce:transition-none">
              <div
                aria-hidden
                className="flex items-center gap-3 rounded-2xl border border-border bg-surface px-3.5 py-3"
              >
                <svg aria-hidden width="18" height="18" viewBox="0 0 24 24" className="text-accent">
                  <path
                    d="M6 10V8a6 6 0 0 1 12 0v2M5 10h14v10H5z"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinejoin="round"
                  />
                </svg>
                <span className="flex-1 font-mono text-sm">forkyou</span>
                <span className="font-display font-bold tabular-nums">3h 10m</span>
                <span className="text-sm text-muted">+142 −38</span>
              </div>
              <div className="flex flex-col gap-1">
                <strong>Only you</strong>
                <span className="text-[15px] leading-normal text-muted">
                  Your projects, every day and hour, lines added and removed, and all your history.
                </span>
              </div>
            </Card>
          </li>
          <li>
            <Card className="flex h-full flex-col gap-4 transition-transform duration-150 hover:-translate-y-0.5 motion-reduce:transition-none">
              <div
                aria-hidden
                className="flex items-center gap-3 rounded-2xl border border-border bg-bg px-3.5 py-3 text-sm"
              >
                <svg
                  aria-hidden
                  width="18"
                  height="18"
                  viewBox="0 0 24 24"
                  className="shrink-0 text-fg"
                >
                  <path
                    d="M12 3l8 3v6c0 4.5-3.4 8-8 9-4.6-1-8-4.5-8-9V6z"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinejoin="round"
                  />
                </svg>
                <span className="flex-1 truncate">
                  <strong>linus</strong> hid <strong>spinr</strong> from the board
                </span>
                <span className="font-mono text-xs text-muted">logged</span>
              </div>
              <div className="flex flex-col gap-1">
                <strong>ForkYou moderators</strong>
                <span className="text-[15px] leading-normal text-muted">
                  Your totals and activity times, to keep the board fair. Never project names or
                  keys, and everything they do is logged.
                </span>
              </div>
            </Card>
          </li>
        </ul>
        <p className="text-sm text-muted">
          Download or delete everything from{" "}
          <Link
            href="/settings#data"
            className="font-semibold text-accent underline-offset-2 hover:underline"
          >
            Settings
          </Link>
          , any time.
        </p>
      </div>
    </section>
  );
}
