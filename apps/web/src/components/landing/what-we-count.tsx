import Link from "next/link";
import { cx } from "@/lib/cx";
import { Ember } from "../ember";
import { ButtonLink, Card } from "../ui";

const PRIVACY = "https://github.com/SalehKhatri/forkyou/blob/main/docs/extensions.md#privacy";

/*
 * Every claim here must stay true to the code: the session schema in packages/shared,
 * docs/extensions.md → Privacy, and what each endpoint returns (/v1/leaderboard,
 * /v1/presence/online, /v1/users/:username and a switched-off profile's
 * /v1/users/:username/private for everyone (ADR 0019), /v1/leaderboard/friends and a
 * switched-off /v1/users/:username for friends (ADR 0017), /v1/me/* for you,
 * /v1/staff/users/:username for staff).
 * Change them together.
 */

/** What one session carries, as stickers. The demo above shows the session itself. */
const COUNTED = [
  { what: "Time spent", rotate: "rotate-2" },
  { what: "The language", rotate: "-rotate-2" },
  { what: "The project's name, for you only", rotate: "rotate-1" },
  { what: "Lines changed, as counts", rotate: "-rotate-3" },
];

/** What never leaves the editor. */
const NEVER = [
  { what: "Your code", rotate: "-rotate-3" },
  { what: "File names and paths", rotate: "rotate-2" },
  { what: "Keystrokes and window titles", rotate: "-rotate-1" },
  { what: "Your email", rotate: "rotate-3" },
];

type Cell = boolean | string;

/**
 * Who can see what. A string is a qualified yes ("if you allow it", "how many"). Friends are the
 * people you've both said yes to (ADR 0017).
 */
const VISIBILITY: Array<{ what: string; everyone: Cell; friends: Cell; you: Cell; staff: Cell }> = [
  { what: "Username and avatar", everyone: true, friends: true, you: true, staff: true },
  {
    what: "Time and top language this week",
    everyone: true,
    friends: true,
    you: true,
    staff: true,
  },
  {
    what: "Time in the last 24 hours and 30 days",
    everyone: "if you're in the top 100",
    friends: true,
    you: true,
    staff: true,
  },
  {
    what: "“Coding now” dot and language",
    everyone: "if you allow it",
    friends: "if you allow it",
    you: true,
    staff: false,
  },
  {
    what: "Pinned badges, row style and title",
    everyone: true,
    friends: true,
    you: true,
    staff: true,
  },
  {
    what: "Your streak, in days, and every badge",
    everyone: "unless you hide your profile",
    friends: true,
    you: true,
    staff: true,
  },
  {
    what: "Moment badges, like Night owl",
    everyone: "if you allow it",
    friends: "if you allow it",
    you: true,
    staff: "if you allow it",
  },
  {
    what: "Every day and hour, lines changed",
    everyone: false,
    friends: false,
    you: true,
    staff: true,
  },
  { what: "Project names", everyone: false, friends: false, you: true, staff: false },
  {
    what: "Your time zone, for badges, your streak and your week",
    everyone: false,
    friends: false,
    you: true,
    staff: false,
  },
  { what: "API keys", everyone: false, friends: false, you: true, staff: "how many" },
];

function Sticker({
  what,
  rotate,
  tone,
}: {
  what: string;
  rotate: string;
  tone: "counted" | "never";
}) {
  const counted = tone === "counted";
  return (
    <li
      className={cx(
        "sticker inline-flex w-max items-center gap-2.5 rounded-full border-[3px] border-sticker-edge py-2 pr-4 pl-2 text-[15px] font-bold text-fg transition-transform duration-150 hover:scale-105 hover:rotate-0 motion-reduce:transition-none",
        counted
          ? "bg-surface shadow-[inset_0_0_0_2px_var(--online)]"
          : "bg-danger-soft shadow-[inset_0_0_0_2px_var(--danger-text)]",
        rotate,
      )}
    >
      <span
        aria-hidden
        className={cx(
          "grid size-7 place-items-center rounded-full",
          counted ? "bg-online text-win-fg" : "bg-danger text-danger-fg",
        )}
      >
        <svg aria-hidden width="14" height="14" viewBox="0 0 24 24">
          <path
            d={counted ? "M5 12.5l4.5 4.5L19 7.5" : "M6 6l12 12M18 6L6 18"}
            fill="none"
            stroke="currentColor"
            strokeWidth="3.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </span>
      <span>{what}</span>
    </li>
  );
}

function Mark({ cell }: { cell: Cell }) {
  if (typeof cell === "string") {
    return <span className="text-sm font-semibold whitespace-nowrap text-accent">{cell}</span>;
  }
  return cell ? (
    <>
      <svg aria-hidden width="20" height="20" viewBox="0 0 24 24" className="text-accent">
        <path
          d="M5 12.5l4.5 4.5L19 7.5"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      <span className="sr-only">Yes</span>
    </>
  ) : (
    <>
      <span aria-hidden className="text-muted">
        —
      </span>
      <span className="sr-only">No</span>
    </>
  );
}

/** The landing page's privacy section: what a session carries, what it never does, who sees what. */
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

      <div className="grid gap-6 md:grid-cols-2">
        <Card aria-labelledby="counted-h" className="flex min-w-0 flex-col gap-5">
          <h3 id="counted-h" className="text-lg font-bold">
            What a session carries
          </h3>
          <ul className="m-0 flex list-none flex-col items-start gap-3.5 p-0 pl-1">
            {COUNTED.map((c) => (
              <Sticker key={c.what} {...c} tone="counted" />
            ))}
          </ul>
          <p className="text-sm text-muted">
            That's all of it. Type in the{" "}
            <a
              href="#demo-h"
              className="font-semibold text-accent underline-offset-2 hover:underline"
            >
              demo above
            </a>{" "}
            to see a real one.
          </p>
        </Card>

        <Card aria-labelledby="never-h" className="flex min-w-0 flex-col gap-5">
          {/* The stamp sits beside the heading rather than over the card, so it never covers text. */}
          <div className="flex items-start justify-between gap-4">
            <h3 id="never-h" className="text-lg font-bold">
              What never leaves your editor
            </h3>
            <span
              aria-hidden
              className="shrink-0 rotate-12 rounded-md border-2 border-danger-text px-2.5 py-1 font-display text-lg font-extrabold tracking-[0.12em] text-danger-text opacity-80"
            >
              NEVER
            </span>
          </div>
          <ul className="m-0 flex list-none flex-col items-start gap-3.5 p-0 pl-1">
            {NEVER.map((n) => (
              <Sticker key={n.what} {...n} tone="never" />
            ))}
          </ul>
          <p className="text-sm text-muted">
            Sign-in only reads your public GitHub profile, so ForkYou never sees your email.
          </p>
        </Card>
      </div>

      <Card aria-labelledby="who-h" className="flex min-w-0 flex-col gap-4">
        <h3 id="who-h" className="text-lg font-bold">
          Who sees what
        </h3>
        {/* Only the table scrolls on a narrow screen, so the heading and the note stay put, and
            its first column stays in view while the values scroll. `relative` keeps the cells'
            screen-reader text (absolutely positioned) inside the scroller, or the page would
            scroll sideways. Below md, where it scrolls, the card's 24 px gutter is padding on the
            first and last columns, not on the scroller, so the frozen column covers it as the
            values scroll under. It's
            focusable, so a keyboard can scroll it too. */}
        <section
          aria-label="Who sees what, table"
          // biome-ignore lint/a11y/noNoninteractiveTabindex: so keyboards can scroll it
          tabIndex={0}
          className="relative -mx-6 overflow-x-auto focus-visible:outline-2 focus-visible:outline-accent md:mx-0"
        >
          <table className="w-full min-w-[600px] border-collapse text-[15px]">
            <thead>
              <tr className="text-left">
                <th
                  scope="col"
                  className="sticky left-0 z-10 w-[174px] min-w-[174px] bg-surface pb-3 pl-6 font-normal md:static md:w-[32%] md:min-w-0 md:pl-0"
                >
                  <span className="sr-only">What</span>
                </th>
                <th scope="col" className="w-[17%] pb-3 font-semibold whitespace-nowrap">
                  Everyone
                </th>
                <th scope="col" className="w-[17%] pb-3 font-semibold whitespace-nowrap">
                  Friends
                </th>
                <th
                  scope="col"
                  className="w-[17%] rounded-t-xl bg-accent-soft px-3 pb-3 font-semibold whitespace-nowrap"
                >
                  Only you
                </th>
                <th
                  scope="col"
                  className="w-[17%] pr-6 pb-3 pl-3 font-semibold whitespace-nowrap md:pr-0"
                >
                  Moderators
                </th>
              </tr>
            </thead>
            <tbody>
              {VISIBILITY.map((row, i) => (
                <tr key={row.what} className="border-t border-border">
                  <th
                    scope="row"
                    className="sticky left-0 z-10 min-w-[174px] bg-surface py-3 pr-4 pl-6 text-left font-medium text-pretty shadow-[1px_0_0_var(--border)] md:static md:min-w-0 md:pl-0 md:shadow-none"
                  >
                    {row.what}
                  </th>
                  <td className="py-3 pr-3">
                    <Mark cell={row.everyone} />
                  </td>
                  <td className="py-3 pr-3">
                    <Mark cell={row.friends} />
                  </td>
                  <td
                    className={cx(
                      "bg-accent-soft px-3 py-3",
                      i === VISIBILITY.length - 1 && "rounded-b-xl",
                    )}
                  >
                    <Mark cell={row.you} />
                  </td>
                  <td className="py-3 pr-6 pl-3 md:pr-0">
                    <Mark cell={row.staff} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
        <p className="text-sm text-muted">
          Moderators look only to keep the board fair, and everything they do is logged. Download or
          delete everything from{" "}
          <Link
            href="/settings#data"
            className="font-semibold text-accent underline-offset-2 hover:underline"
          >
            Settings
          </Link>
          , any time.
        </p>
      </Card>
    </section>
  );
}
