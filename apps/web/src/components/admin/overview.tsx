import type { StaffOverview } from "@forkyou/shared";
import { formatHours, percent } from "@/lib/format";
import { languageName } from "@/lib/languages";
import { editorName } from "@/lib/profile";
import { Card, LanguageLogo, LedPanel, OnlineDot, ProgressBar } from "../ui";
import { DaysChart } from "./days-chart";

const count = (n: number) => n.toLocaleString("en-GB");
const tileValue = "font-display text-4xl leading-none font-bold tracking-[-0.03em] tabular-nums";

function Tile({ label, value, note }: { label: string; value: number; note: string }) {
  return (
    <Card className="flex flex-col gap-1.5 px-5 py-4.5">
      <span className="text-[13px] text-muted">{label}</span>
      <span className={tileValue}>{count(value)}</span>
      <span className="text-[13px] text-muted">{note}</span>
    </Card>
  );
}

/** The service at a glance: accounts, who coded, the last 30 days, languages and editors. */
export function Overview({ data }: { data: StaffOverview }) {
  const topLanguage = data.languages[0]?.seconds ?? 0;
  return (
    <div className="flex flex-col gap-5.5">
      <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-5">
        <Tile
          label="Accounts"
          value={data.users.total}
          note={`${count(data.users.staff)} staff · ${count(data.users.hiddenFromLeaderboard)} hidden`}
        />
        <Tile label="Coded today" value={data.activeUsers.today} note="UTC day so far" />
        <Tile label="This week" value={data.activeUsers.week} note="last 7 days" />
        <Tile label="This month" value={data.activeUsers.month} note="last 30 days" />
        <LedPanel className="flex flex-col gap-1.5 rounded-[20px] px-5 py-4.5">
          <span className="flex items-center gap-2 text-[13px] text-led-muted">
            <span aria-hidden className="flex">
              <OnlineDot onDark />
            </span>
            Coding right now
          </span>
          <span className="font-pixel text-[38px] leading-none glow-accent">
            {count(data.onlineNow)}
          </span>
          <span className="text-[13px] text-led-muted">who show it</span>
        </LedPanel>
      </div>

      <DaysChart days={data.days} />

      <div className="grid gap-5.5 lg:grid-cols-[2fr_1fr]">
        <Card aria-labelledby="top-languages" className="flex flex-col gap-3 px-6 py-5.5">
          <div className="flex items-baseline justify-between gap-2.5">
            <h2
              id="top-languages"
              className="font-display text-[22px] font-extrabold tracking-[-0.02em]"
            >
              Top languages
            </h2>
            <span className="text-[13px] text-muted">last 30 days</span>
          </div>
          {data.languages.length === 0 ? (
            <p className="m-0 text-[15px] text-muted">Nothing coded yet.</p>
          ) : (
            <ul className="m-0 flex list-none flex-col gap-3 p-0">
              {data.languages.map((l) => (
                <li
                  key={l.language}
                  className="grid grid-cols-[22px_110px_minmax(0,1fr)_64px] items-center gap-3"
                >
                  <LanguageLogo language={l.language} />
                  <span className="truncate text-[15px] font-medium">
                    {languageName(l.language)}
                  </span>
                  <ProgressBar
                    value={percent(l.seconds, topLanguage)}
                    label={`${languageName(l.language)}, compared with the top language`}
                    className="h-2.5"
                  />
                  <span className="text-right font-display text-[15px] font-bold tabular-nums">
                    {formatHours(l.seconds)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card aria-labelledby="editors" className="flex flex-col gap-3 px-6 py-5.5">
          <div className="flex items-baseline justify-between gap-2.5">
            <h2 id="editors" className="font-display text-[22px] font-extrabold tracking-[-0.02em]">
              Editors
            </h2>
            <span className="text-[13px] text-muted">last 7 days</span>
          </div>
          {data.editors.length === 0 ? (
            <p className="m-0 text-[15px] text-muted">No sessions this week.</p>
          ) : (
            <ul className="m-0 flex list-none flex-col gap-2 p-0">
              {data.editors.map((e) => (
                <li
                  key={e.editor}
                  className="flex items-center gap-3 rounded-[14px] bg-bg px-3.5 py-3"
                >
                  <span
                    aria-hidden
                    className="grid size-8.5 place-items-center rounded-[10px] bg-led text-led-accent"
                  >
                    <svg aria-hidden width="20" height="20" viewBox="0 0 24 24">
                      <path
                        d="M8 7l-5 5 5 5M16 7l5 5-5 5"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2.2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  </span>
                  <span className="flex-1 text-[15px] font-semibold">{editorName(e.editor)}</span>
                  <span className="font-display text-lg font-bold tabular-nums">
                    {formatHours(e.seconds)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}
