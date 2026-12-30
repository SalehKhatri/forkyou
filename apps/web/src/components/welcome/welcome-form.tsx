"use client";

import {
  DISPLAY_NAME_MAX,
  displayNameSchema,
  HEARD_FROM,
  type HeardFrom,
  type MeResponse,
  type SettingsUpdate,
} from "@forkyou/shared";
import { useRouter } from "next/navigation";
import { useEffect, useId, useState, useSyncExternalStore } from "react";
import { api } from "@/lib/api.client";
import { cx } from "@/lib/cx";
import { afterWelcome, type EditorPick, HEARD_FROM_LABELS } from "@/lib/welcome";
import { PRIVACY_COPY } from "../privacy-settings";
import { Avatar, Button, Checkbox, choiceChosen, choiceClass, Notice, TextField } from "../ui";

type Privacy = Pick<
  MeResponse,
  "showPresence" | "showLanguage" | "showMomentBadges" | "profilePublic"
>;
const PRIVACY_KEYS = ["showPresence", "showLanguage", "showMomentBadges", "profilePublic"] as const;

const EDITORS: { id: EditorPick; label: string }[] = [
  { id: "vscode", label: "VS Code" },
  { id: "other", label: "Something else" },
];

/**
 * Every question is optional (ADR 0032). Save writes what changed, then marks the step done; Skip
 * only marks it done. `back` is where you were headed; `askHeardFrom` is for new accounts only.
 */
export function WelcomeForm({
  me,
  back,
  hasKey,
  askHeardFrom,
}: {
  me: MeResponse;
  back: string;
  hasKey: boolean;
  askHeardFrom: boolean;
}) {
  const router = useRouter();
  const [name, setName] = useState(() => firstName(me));
  const [privacy, setPrivacy] = useState<Privacy>({
    showPresence: me.showPresence,
    showLanguage: me.showLanguage,
    showMomentBadges: me.showMomentBadges,
    profilePublic: me.profilePublic,
  });
  const [editor, setEditor] = useState<EditorPick | null>(null);
  const [heardFrom, setHeardFrom] = useState<HeardFrom | null>(null);
  const [busy, setBusy] = useState<"save" | "skip" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const timeZone = useSyncExternalStore(noSubscribe, deviceZone, noZone);

  // The request the profile makes, so the API saves your zone now and your first badges and
  // streak days don't fall back to UTC. Only the saving matters, not the answer.
  useEffect(() => {
    const tz = deviceZone();
    api(`/v1/me/stats?range=7d&tz=${encodeURIComponent(tz)}&streak=false`).catch(() => {});
  }, []);

  const parsed = name.trim() === "" ? null : displayNameSchema.safeParse(name);
  const nameError = parsed && !parsed.success ? parsed.error.issues[0]?.message : undefined;
  const shownName = parsed?.success ? parsed.data : null;
  const previewName = shownName ?? (nameError ? name.trim() : null);
  const describedBy = useId();

  async function finish(save: boolean) {
    setBusy(save ? "save" : "skip");
    setError(null);
    try {
      if (save) {
        const patch: SettingsUpdate = {};
        if (shownName !== me.displayName) patch.displayName = shownName;
        for (const k of PRIVACY_KEYS) if (privacy[k] !== me[k]) patch[k] = privacy[k];
        if (Object.keys(patch).length > 0) {
          await api("/v1/me/settings", { method: "PATCH", body: JSON.stringify(patch) });
        }
      }
      await api("/v1/me/welcome", {
        method: "POST",
        body: JSON.stringify(save && heardFrom ? { heardFrom } : {}),
      });
      router.push(afterWelcome(back, hasKey, editor));
    } catch (err) {
      setError((err as Error).message);
      setBusy(null);
    }
  }

  return (
    <form
      className="flex flex-col gap-6"
      onSubmit={(e) => {
        e.preventDefault();
        void finish(true);
      }}
    >
      <Section title="Your name" who="everyone, always beside your username">
        <TextField
          label="Display name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={DISPLAY_NAME_MAX * 2}
          autoComplete="nickname"
          dir="auto"
          spellCheck={false}
          error={nameError}
          hint={`Up to ${DISPLAY_NAME_MAX} characters. Leave it empty to show only your username.`}
        />
        <div className="flex flex-col gap-2 rounded-2xl border border-border bg-surface px-3 py-3.5 sm:px-4">
          <span className="text-xs font-semibold tracking-[0.04em] text-muted uppercase">
            Preview
          </span>
          <span className="flex min-w-0 items-center gap-2.5">
            <Avatar src={me.avatarUrl} name={me.username} size={32} />
            <span className="flex min-w-0 flex-wrap items-baseline gap-x-2">
              {/* What you typed even while the rules refuse it, so the preview doesn't look empty. */}
              {previewName && (
                <bdi
                  className={cx(
                    "truncate text-[15px] font-semibold",
                    nameError && "text-muted line-through",
                  )}
                >
                  {previewName}
                </bdi>
              )}
              <span
                className={cx("font-mono", previewName ? "text-sm text-muted" : "font-semibold")}
              >
                @{me.username}
              </span>
            </span>
          </span>
        </div>
      </Section>

      <Section title="Your time zone" who="only you">
        <p className="m-0 flex flex-wrap items-baseline gap-x-2 text-[15px]">
          <span className="font-semibold">
            {timeZone ? zoneName(timeZone) : "Your device's zone"}
          </span>
          <span className="text-sm text-muted">follows your device</span>
        </p>
        <p className="m-0 text-sm text-muted">
          It decides when your days start, for streaks and badges.
        </p>
      </Section>

      <Section id="welcome-editor" title="Your editor" who="nobody, it isn't saved">
        <Picks labelledBy="welcome-editor" options={EDITORS} value={editor} onChange={setEditor} />
        {editor === "vscode" && (
          <p className="m-0 text-sm text-muted">
            Next you'll install the extension and create a key for it.
          </p>
        )}
        {editor === "other" && (
          <p className="m-0 text-sm text-muted">
            ForkYou runs in VS Code for now. You can set it up later in Settings.
          </p>
        )}
      </Section>

      <Section title="Privacy" who="each option below says">
        <div className="flex flex-col gap-4">
          {PRIVACY_KEYS.map((k) => {
            const off = k === "showLanguage" && !privacy.showPresence;
            return (
              <div key={k} className={cx("flex flex-col gap-0.5", off && "opacity-60")}>
                <Checkbox
                  label={<span className="font-semibold">{PRIVACY_COPY[k].label}</span>}
                  checked={off ? false : privacy[k]}
                  disabled={off}
                  aria-describedby={`${describedBy}-${k}`}
                  onChange={(e) => setPrivacy({ ...privacy, [k]: e.target.checked })}
                />
                <span id={`${describedBy}-${k}`} className="pl-7 text-sm text-muted">
                  {PRIVACY_COPY[k].description}
                </span>
              </div>
            );
          })}
        </div>
      </Section>

      {askHeardFrom && (
        <Section
          id="welcome-heard"
          title="Where did you hear about ForkYou?"
          who="nobody, it only adds to a monthly count"
        >
          <Picks
            labelledBy="welcome-heard"
            options={HEARD_FROM.map((id) => ({ id, label: HEARD_FROM_LABELS[id] }))}
            value={heardFrom}
            onChange={setHeardFrom}
          />
        </Section>
      )}

      {error && (
        <Notice tone="danger" role="alert">
          {error}
        </Notice>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <Button
          type="submit"
          variant="primary"
          busy={busy === "save"}
          disabled={busy !== null || nameError !== undefined}
          aria-describedby={nameError ? `${describedBy}-save` : undefined}
        >
          Save and continue
        </Button>
        <Button
          type="button"
          variant="quiet"
          busy={busy === "skip"}
          disabled={busy !== null}
          onClick={() => void finish(false)}
        >
          Skip
        </Button>
        <span className="flex flex-col text-sm text-muted">
          {nameError && (
            <span id={`${describedBy}-save`} className="font-medium text-danger-text">
              Fix your name above, or clear it, to save.
            </span>
          )}
          <span>Skip saves none of these answers. You can change them all in Settings.</span>
        </span>
      </div>
    </form>
  );
}

function Section({
  id,
  title,
  who,
  children,
}: {
  id?: string;
  title: string;
  who: string;
  children: React.ReactNode;
}) {
  return (
    <section className="flex flex-col gap-3 border-t border-border pt-5 first:border-t-0 first:pt-0">
      <div className="flex flex-col gap-0.5">
        <h2 id={id} className="font-display text-xl font-extrabold tracking-[-0.02em]">
          {title}
        </h2>
        <p className="m-0 text-[13px] text-muted">Who sees it: {who}</p>
      </div>
      {children}
    </section>
  );
}

/** Tap one; tap it again to take the answer back. */
function Picks<T extends string>({
  labelledBy,
  options,
  value,
  onChange,
}: {
  /** The heading that asks the question, so it's read once, not twice. */
  labelledBy: string;
  options: { id: T; label: string }[];
  value: T | null;
  onChange: (value: T | null) => void;
}) {
  return (
    <fieldset
      aria-labelledby={labelledBy}
      className="m-0 flex min-w-0 flex-wrap gap-2.5 border-0 p-0"
    >
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          aria-pressed={value === o.id}
          onClick={() => onChange(value === o.id ? null : o.id)}
          className={cx(
            choiceClass,
            "inline-flex min-h-11 min-w-11 items-center justify-center rounded-full px-3.5 text-sm font-medium",
            // A fill as well as the ring, so picked never looks like merely focused. `!`
            // because cx doesn't merge, and choiceClass sets its own background.
            value === o.id && `${choiceChosen} bg-accent-soft!`,
          )}
        >
          {o.label}
        </button>
      ))}
    </fieldset>
  );
}

/** GitHub's name when the rules allow it, else the username, so the step never opens on an error. */
function firstName(me: MeResponse): string {
  if (me.displayName) return me.displayName;
  const github = me.name ? displayNameSchema.safeParse(me.name) : null;
  return github?.success ? github.data : me.username;
}

/** "America/New_York" as "America / New York". */
const zoneName = (zone: string) => zone.replaceAll("_", " ").replaceAll("/", " / ");

const noSubscribe = () => () => {};
const deviceZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;
const noZone = () => "";
