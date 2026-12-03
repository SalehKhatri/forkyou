import { BoardPreview, codingNowLabel } from "@/components/landing/board-preview";
import { InstallCommand } from "@/components/landing/install-command";
import { ButtonLink, LedPanel, OnlineDot } from "@/components/ui";
import { getLeaderboard, getOnline } from "@/lib/api.server";

const REPO = "https://github.com/SalehKhatri/forkyou";

/**
 * Decorative chips around the board: the moments ForkYou is about. They sit outside the board,
 * never over a number, and are hidden from screen readers.
 */
const STICKERS = [
  { text: "You passed linus", className: "-top-14 right-6 float-slow", arrow: true },
  { text: "12-day streak", className: "-bottom-12 left-6 float-mid", flame: true },
  { text: "NEW BEST 6h 12m", className: "-bottom-16 right-10 float-fast", pixel: true },
];

export default async function Home() {
  const [online, board] = await Promise.all([
    getOnline(),
    getLeaderboard("week").catch(() => ({ range: "week" as const, entries: [] })),
  ]);
  const codingNow = codingNowLabel(online.count);

  return (
    <div className="flex flex-col gap-24">
      <section
        aria-labelledby="hero"
        className="grid items-center gap-x-14 gap-y-16 pt-4 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)]"
      >
        <div className="flex flex-col items-start gap-6">
          {codingNow && (
            <span className="inline-flex items-center gap-2 font-mono text-sm text-muted">
              <span aria-hidden className="flex">
                <OnlineDot />
              </span>
              {codingNow}
            </span>
          )}
          <h1
            id="hero"
            className="font-display text-[clamp(48px,7vw,84px)] leading-[0.95] font-extrabold tracking-[-0.04em] text-balance"
          >
            Every minute in the editor{" "}
            <span className="font-serif font-normal text-accent italic">counts.</span>
          </h1>
          <p className="max-w-xl text-lg leading-relaxed text-muted text-pretty">
            A coding-time tracker for VS Code with streaks, badges and a weekly leaderboard. Idle
            time doesn't count, and your code and file paths never leave your machine.
          </p>
          <div className="flex flex-wrap gap-3">
            <ButtonLink href="#install" variant="primary">
              Install for VS Code
            </ButtonLink>
            <ButtonLink href="/leaderboard">See this week's board</ButtonLink>
          </div>
          <p className="font-mono text-sm text-muted">Free and MIT licensed. More editors later.</p>
        </div>

        <div className="relative xl:my-12">
          {/* biome-ignore lint/performance/noImgElement: a small SVG sticker */}
          <img
            src="/brand/ember-happy.svg"
            alt=""
            width={96}
            height={96}
            className="sticker ember-breathe absolute -top-16 left-8 z-10"
          />
          <section aria-labelledby="board-preview">
            <BoardPreview entries={board.entries} />
          </section>
          <div aria-hidden className="hidden xl:block">
            {STICKERS.map((s) => (
              <span
                key={s.text}
                className={`sticker absolute z-20 inline-flex items-center gap-2 rounded-full bg-surface px-4 py-2.5 text-sm font-semibold text-fg ${s.className}`}
              >
                {s.arrow && (
                  <svg aria-hidden width="14" height="14" viewBox="0 0 24 24">
                    <path d="M12 4l8 10h-5v6H9v-6H4z" fill="currentColor" />
                  </svg>
                )}
                {s.flame && (
                  // biome-ignore lint/performance/noImgElement: a small SVG sticker
                  <img src="/brand/streak-flame.svg" alt="" width={20} height={20} />
                )}
                <span className={s.pixel ? "font-pixel" : undefined}>{s.text}</span>
              </span>
            ))}
          </div>
        </div>
      </section>

      <LedPanel id="install" className="flex flex-col gap-8 rounded-panel p-8 sm:p-10">
        <div className="flex flex-wrap items-center justify-between gap-8">
          <div className="flex items-center gap-5">
            {/* biome-ignore lint/performance/noImgElement: a small SVG sticker */}
            <img
              src="/brand/ember-party.svg"
              alt=""
              width={104}
              height={104}
              className="sticker ember-breathe"
            />
            <p className="font-display text-[clamp(32px,4vw,48px)] leading-none font-extrabold tracking-[-0.03em]">
              See you on <span className="glow-accent">the board.</span>
            </p>
          </div>
          <div className="flex w-full max-w-md flex-col gap-2">
            <span className="text-sm text-led-fg/70">Install for VS Code</span>
            <InstallCommand />
          </div>
        </div>
        <div className="flex flex-wrap gap-x-6 gap-y-2 border-t border-led-fg/15 pt-5 text-sm text-led-fg/70">
          <span>MIT licensed</span>
          <a className="text-led-fg hover:text-led-accent" href={REPO}>
            GitHub
          </a>
          <a
            className="text-led-fg hover:text-led-accent"
            href={`${REPO}/blob/main/docs/extensions.md#privacy`}
          >
            Privacy
          </a>
          <a className="text-led-fg hover:text-led-accent" href={`${REPO}/blob/main/docs/api.md`}>
            API
          </a>
          <span>Language logos from Devicon (MIT)</span>
        </div>
      </LedPanel>
    </div>
  );
}
