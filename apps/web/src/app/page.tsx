import { Board } from "@/components/board/board";
import { Earn } from "@/components/landing/earn";
import { HeroStickers } from "@/components/landing/hero-stickers";
import { InstallCommand } from "@/components/landing/install-command";
import { TypingDemo } from "@/components/landing/typing-demo";
import { Week } from "@/components/landing/week";
import { WhatWeCount } from "@/components/landing/what-we-count";
import { ButtonLink, LedPanel, OnlineDot } from "@/components/ui";
import { getLeaderboard, getMe, getOnline } from "@/lib/api.server";
import { codingNowLabel } from "@/lib/board";

const REPO = "https://github.com/SalehKhatri/forkyou";

export default async function Home() {
  const [online, board, me] = await Promise.all([
    getOnline(),
    getLeaderboard("week").catch(() => ({ range: "week" as const, entries: [] })),
    getMe(),
  ]);
  const codingNow = codingNowLabel(online.count);

  return (
    <div className="flex flex-col gap-24">
      <section
        aria-labelledby="hero"
        className="relative grid items-center gap-x-14 gap-y-16 pt-4 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)]"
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

        <div className="relative xl:my-20">
          {/* biome-ignore lint/performance/noImgElement: a small SVG sticker */}
          <img
            src="/brand/ember-happy.svg"
            alt=""
            width={96}
            height={96}
            className="sticker ember-breathe absolute -top-16 left-8 z-10"
          />
          <section aria-labelledby="board-preview">
            {/* The real board, top five, so the preview always looks like the board. */}
            <Board
              entries={board.entries.slice(0, 5)}
              yourUsername={me && !me.leaderboardHidden ? me.username : undefined}
              label="This week's top five"
              headers={false}
              peek={false}
              controls={
                <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                  <h2
                    id="board-preview"
                    className="font-pixel text-xl whitespace-nowrap glow-accent"
                  >
                    THIS WEEK
                  </h2>
                  <span className="font-mono text-xs whitespace-nowrap text-led-fg/70">
                    last 7 days, live
                  </span>
                </div>
              }
            />
          </section>
        </div>
        <HeroStickers />
      </section>

      <TypingDemo />

      <WhatWeCount />

      <Week />

      <Earn />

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
          <a className="tap text-led-fg hover:text-led-accent" href={REPO}>
            GitHub
          </a>
          <a
            className="tap text-led-fg hover:text-led-accent"
            href={`${REPO}/blob/main/docs/extensions.md#privacy`}
          >
            Privacy
          </a>
          <a
            className="tap text-led-fg hover:text-led-accent"
            href={`${REPO}/blob/main/docs/api.md`}
          >
            API
          </a>
          <span>Language logos from Devicon (MIT)</span>
        </div>
      </LedPanel>
    </div>
  );
}
