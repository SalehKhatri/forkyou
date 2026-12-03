import type { LeaderboardEntry } from "@forkyou/shared";
import { formatDuration } from "@/lib/format";
import { Avatar, LanguageLogo, LedPanel, Medal } from "../ui";

/** "37 people coding right now"; nothing when nobody is, so the hero never says "0". */
export function codingNowLabel(count: number): string | null {
  if (count <= 0) return null;
  return `${count} ${count === 1 ? "person" : "people"} coding right now`;
}

/**
 * The top of this week's real board, on the LED panel, for the landing page. Row styles and
 * badges join it when they're built (#39, #40).
 */
export function BoardPreview({ entries }: { entries: LeaderboardEntry[] }) {
  const top = entries.slice(0, 5);
  return (
    <LedPanel className="flex flex-col gap-3 p-5 sm:p-6">
      <div className="flex items-baseline justify-between gap-3 px-1">
        <h2 id="board-preview" className="font-pixel text-xl glow-accent">
          THIS WEEK
        </h2>
        <span className="font-mono text-xs text-led-fg/70">last 7 days, live</span>
      </div>
      {top.length === 0 ? (
        <p className="px-1 py-6 text-[15px] text-led-fg/80">
          Nothing on the board yet. Open a file and start working.
        </p>
      ) : (
        <ol aria-labelledby="board-preview" className="m-0 flex list-none flex-col gap-1 p-0">
          {top.map((e) => (
            <li
              key={e.username}
              className="grid grid-cols-[40px_32px_minmax(0,1fr)_24px_auto] items-center gap-3 rounded-xl px-2 py-2"
            >
              <span className="flex">
                {e.rank <= 3 ? (
                  <Medal rank={e.rank as 1 | 2 | 3} />
                ) : (
                  <span className="pl-2 font-pixel text-lg text-led-fg/70">
                    {String(e.rank).padStart(2, "0")}
                  </span>
                )}
              </span>
              <Avatar src={e.avatarUrl} name={e.username} size={32} />
              <span className="truncate font-semibold">{e.username}</span>
              <LanguageLogo language={e.topLanguage} onDark labelled />
              <span className="text-right font-pixel text-lg glow-accent">
                {formatDuration(e.totalSeconds)}
              </span>
            </li>
          ))}
        </ol>
      )}
    </LedPanel>
  );
}
