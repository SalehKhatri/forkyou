import Link from "next/link";
import { ButtonLink, Card } from "../ui";

const PRIVACY = "https://github.com/SalehKhatri/forkyou/blob/main/docs/extensions.md#privacy";

/**
 * Every claim here must stay true to the code (docs/extensions.md → Privacy, ADR 0009). Change
 * them together.
 */
const NEVER = [
  { what: "Your code.", why: "Not a line, not a diff. Lines added is a count." },
  { what: "File names and paths.", why: "The language comes from the editor, not the file." },
  { what: "Keystrokes or window titles.", why: "Activity only keeps the clock running." },
  { what: "Your email.", why: "Sign-in only reads your public GitHub profile." },
];

const WHO = [
  {
    who: "Everyone, on the board",
    what: "Your GitHub username and avatar, your time and top language this week, and, if you allow them, your “coding now” dot and what you're coding in.",
    icon: "M3 12s3.5-7 9-7 9 7 9 7-3.5 7-9 7-9-7-9-7zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z",
    highlight: false,
  },
  {
    who: "Only you",
    what: "Your projects, every day and hour, lines added and removed, and all your history.",
    icon: "M6 10V8a6 6 0 0 1 12 0v2M5 10h14v10H5z",
    highlight: true,
  },
  {
    who: "ForkYou moderators",
    what: "Your totals and activity times, to keep the board fair. Never project names or keys, and everything they do is logged.",
    icon: "M12 3l8 3v6c0 4.5-3.4 8-8 9-4.6-1-8-4.5-8-9V6z",
    highlight: false,
  },
];

/** The landing page's privacy section: what's never collected, and who sees what. */
export function WhatWeCount() {
  return (
    <section id="what-we-count" aria-labelledby="count-h" className="flex flex-col gap-7">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h2
          id="count-h"
          className="max-w-3xl font-display text-[clamp(34px,4.5vw,52px)] leading-none font-extrabold tracking-[-0.03em]"
        >
          What we count, and what we{" "}
          <span className="font-serif font-normal text-accent italic">never see.</span>
        </h2>
        <ButtonLink href={PRIVACY}>Read the privacy details</ButtonLink>
      </div>

      <div className="grid items-start gap-5 md:grid-cols-2">
        <Card className="flex flex-col gap-4">
          <h3 className="text-lg font-bold">Never leaves your editor</h3>
          <ul className="m-0 flex list-none flex-col gap-3.5 p-0">
            {NEVER.map((x) => (
              <li key={x.what} className="flex items-start gap-3 text-[15px] leading-normal">
                <svg aria-hidden width="28" height="28" viewBox="0 0 24 24" className="shrink-0">
                  <circle cx="12" cy="12" r="11" className="fill-danger-soft" />
                  <path
                    d="M8 8l8 8M16 8l-8 8"
                    className="stroke-danger-text"
                    strokeWidth="2.4"
                    strokeLinecap="round"
                  />
                </svg>
                <span>
                  <strong>{x.what}</strong> <span className="text-muted">{x.why}</span>
                </span>
              </li>
            ))}
          </ul>
        </Card>

        <Card className="flex flex-col gap-3.5">
          <h3 className="text-lg font-bold">Who sees what</h3>
          <ul className="m-0 flex list-none flex-col gap-2.5 p-0">
            {WHO.map((w) => (
              <li
                key={w.who}
                className={`grid grid-cols-[40px_minmax(0,1fr)] items-start gap-3.5 rounded-2xl p-3.5 ${w.highlight ? "bg-accent-soft" : "bg-bg"}`}
              >
                <span className="grid size-10 place-items-center rounded-xl border border-border bg-surface">
                  <svg aria-hidden width="22" height="22" viewBox="0 0 24 24">
                    <path
                      d={w.icon}
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.8"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                </span>
                <span className="flex flex-col gap-0.5">
                  <strong>{w.who}</strong>
                  <span className="text-[15px] leading-normal text-muted">{w.what}</span>
                </span>
              </li>
            ))}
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
        </Card>
      </div>
    </section>
  );
}
