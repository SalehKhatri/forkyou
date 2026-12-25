"use client";

import { useState } from "react";
import { Ember } from "@/components/ember";
import {
  Avatar,
  Button,
  ButtonLink,
  Card,
  CardTitle,
  Checkbox,
  Chip,
  Dialog,
  DialogClose,
  LanguageLogo,
  LanguageLogos,
  LedPanel,
  Medal,
  Notice,
  OnlineDot,
  Pill,
  ProgressBar,
  Select,
  Skeleton,
  Switch,
  Tab,
  TabList,
  TabPanel,
  Tabs,
  TextArea,
  TextField,
  Toast,
} from "@/components/ui";

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-3">
      <h3 className="font-mono text-xs tracking-[0.04em] text-muted uppercase">{title}</h3>
      {children}
    </section>
  );
}

export function Showcase({ theme }: { theme: "light" | "dark" }) {
  const [online, setOnline] = useState(true);
  const [language, setLanguage] = useState(true);
  const [timeWindow, setTimeWindow] = useState("week");
  const [busy, setBusy] = useState(false);
  const [range, setRange] = useState("7d");
  const [whose, setWhose] = useState("everyone");
  const [toast, setToast] = useState(true);

  return (
    <div
      data-theme={theme}
      className="flex min-w-0 flex-col gap-8 rounded-panel border border-border bg-bg p-6 text-fg"
    >
      <h2 className="font-mono text-xs text-muted uppercase">{theme}</h2>

      <Section title="Buttons">
        <div className="flex flex-wrap items-center gap-2.5">
          <Button variant="primary">Create key</Button>
          <Button>Download my data</Button>
          <Button variant="quiet">Cancel</Button>
          <Button variant="danger">Revoke key</Button>
          <Button variant="danger-soft">Revoke</Button>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <Button variant="primary" size="sm" busy={busy} onClick={() => setBusy(true)}>
            {busy ? "Saving" : "Save (click me)"}
          </Button>
          <Button size="sm" disabled>
            Disabled
          </Button>
          <ButtonLink href="/leaderboard" size="sm">
            A link that looks like a button
          </ButtonLink>
          {busy && (
            <Button size="sm" variant="quiet" onClick={() => setBusy(false)}>
              Reset
            </Button>
          )}
        </div>
      </Section>

      <Section title="Form controls">
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField label="Key name" placeholder="e.g. Work laptop" hint="Up to 64 characters." />
          <TextField label="Look up an account" defaultValue="@" error="Type a GitHub username." />
          <Select
            label="Time window"
            value={timeWindow}
            onValueChange={setTimeWindow}
            options={[
              { value: "day", label: "Today" },
              { value: "week", label: "This week" },
              { value: "month", label: "This month" },
            ]}
          />
          <TextField label="Disabled" disabled defaultValue="Can't change this" />
        </div>
        <TextArea label="Reason" placeholder="What you saw, in a sentence." />
        <Checkbox label="Show the reason to them" defaultChecked />
        <Switch
          checked={online}
          onCheckedChange={setOnline}
          label="Show when I'm online"
          description="A green dot next to your name while you're coding."
        />
        <Switch
          checked={online && language}
          onCheckedChange={setLanguage}
          disabled={!online}
          label="Show what I'm coding in"
          description="Needs the setting above."
        />
      </Section>

      <Section title="Pills, chips and status">
        <div className="flex flex-wrap items-center gap-2">
          <Pill tone="win">NEW</Pill>
          <Pill tone="you">YOU</Pill>
          <Pill tone="accent">Admin</Pill>
          <Pill>Moderator</Pill>
          <Pill tone="danger">Hidden from the board</Pill>
          <Pill>
            <OnlineDot /> Coding now
          </Pill>
          <Chip>fy_9c2e…</Chip>
        </div>
        <div className="flex flex-wrap items-center gap-4">
          <Medal rank={1} />
          <Medal rank={2} />
          <Medal rank={3} />
          <Avatar src={null} name="ada" size={32} />
          <Avatar src={null} name="linus" size={40} you />
        </div>
        <div className="flex flex-col gap-2">
          <span className="flex justify-between text-[15px]">
            <strong>
              Pass tove <span className="font-normal text-muted">for #11</span>
            </strong>
            <span className="font-semibold text-accent tabular-nums">1h 18m to go</span>
          </span>
          <ProgressBar value={88} label="Progress to passing tove" />
          <ProgressBar value={87} tone="win" label="Progress to the top 10" />
        </div>
      </Section>

      <Section title="Language logos">
        <div className="flex flex-wrap items-center gap-4 text-[15px]">
          <span className="flex items-center gap-2">
            <LanguageLogo language="typescript" /> TypeScript
          </span>
          <span className="flex items-center gap-2">
            <LanguageLogo language="rust" /> Rust
          </span>
          <span className="flex items-center gap-2">
            <LanguageLogo language="sql" /> SQL (no logo)
          </span>
          <LanguageLogos languages={["typescript", "python", "go", "rust", "c", "zig", "lua"]} />
        </div>
        <LedPanel className="flex flex-wrap items-center gap-4 p-4 text-[15px]">
          <span className="flex items-center gap-2">
            <LanguageLogo language="rust" /> Rust, inverted on the panel
          </span>
          <LanguageLogos
            onLedPanel
            languages={["markdown", "typescript", "sql", "elixir", "kotlin", "ruby"]}
          />
        </LedPanel>
      </Section>

      <Section title="Cards, panels and notices">
        <div className="grid grid-cols-[repeat(auto-fit,minmax(170px,1fr))] gap-3">
          <Card className="flex flex-col gap-1 p-4">
            <span className="text-[13px] text-muted">Today</span>
            <span className="font-display text-[32px] leading-none font-bold tabular-nums">
              2h 14m
            </span>
            <span className="text-[13px] font-semibold text-win-text">Best this week</span>
          </Card>
          <Card className="flex flex-col gap-1 p-4">
            <span className="text-[13px] text-muted">Rank this week</span>
            <span className="font-display text-[32px] leading-none font-bold text-accent tabular-nums">
              #12
            </span>
          </Card>
          <LedPanel className="flex flex-col gap-1 p-4">
            <span className="text-[13px] text-led-fg/70">Streak</span>
            <span className="font-pixel text-[32px] leading-none glow-win">12 DAYS</span>
          </LedPanel>
        </div>
        <Card>
          <CardTitle action={<Button size="sm">Action</Button>}>Card title</CardTitle>
          <p className="text-[15px] text-muted">A card holds one piece of content.</p>
        </Card>
        <Notice title="You're hidden from the leaderboard.">Your own stats keep updating.</Notice>
        <Notice tone="danger">This API key was revoked. Create a new one in Settings.</Notice>
      </Section>

      <Section title="Tabs and loading">
        <Tabs value={range} onValueChange={setRange}>
          <TabList aria-label="Range">
            <Tab value="7d">7 days</Tab>
            <Tab value="30d">30 days</Tab>
            <Tab value="365d">Year</Tab>
          </TabList>
          <TabPanel value={range} className="mt-3 text-[15px] text-muted">
            Showing {range}.
          </TabPanel>
        </Tabs>
        <LedPanel className="px-4 pt-2 pb-4">
          <Tabs value={whose} onValueChange={setWhose}>
            <TabList variant="led" aria-label="Whose board">
              <Tab variant="led" value="everyone">
                Everyone
              </Tab>
              <Tab variant="led" value="friends">
                Friends
              </Tab>
            </TabList>
            <TabPanel value={whose} className="mt-3 text-[15px] text-led-muted">
              Showing {whose === "friends" ? "you and your friends" : "the top 100"}.
            </TabPanel>
          </Tabs>
        </LedPanel>
        <div aria-busy className="flex flex-col gap-2">
          <Skeleton className="h-11.5 w-32" />
          <Skeleton className="h-4 w-44" />
        </div>
      </Section>

      <Section title="Dialog">
        <Dialog
          title="Revoke Work laptop?"
          description="The editor using this key stops uploading until you give it a new one. Time it already sent stays."
          trigger={
            <Button variant="secondary" size="sm">
              Open a dialog
            </Button>
          }
        >
          <div className="flex justify-end gap-2.5">
            <DialogClose asChild>
              <Button variant="quiet" size="sm">
                Cancel
              </Button>
            </DialogClose>
            <DialogClose asChild>
              <Button variant="danger" size="sm">
                Revoke key
              </Button>
            </DialogClose>
          </div>
        </Dialog>
      </Section>

      <Section title="Toast">
        <Button variant="secondary" size="sm" onClick={() => setToast(true)}>
          Show a toast
        </Button>
        {toast && (
          <Toast onDismiss={() => setToast(false)}>
            <strong className="font-semibold">You earned Bonfire!</strong>
          </Toast>
        )}
      </Section>

      <Section title="Ember (click her)">
        <Ember
          label="Ask Ember for her next line"
          lines={[
            { mood: "focus", text: "1h 18m to pass tove. That's one long afternoon." },
            { mood: "happy", text: "You're 38m ahead of ken. Keep the gap." },
            { mood: "shades", text: "New best: 6h 12m on Tuesday." },
          ]}
        />
        <Ember size={64} label="Ember" lines={[{ mood: "sleep", text: "Nothing tracked yet." }]} />
      </Section>
    </div>
  );
}
