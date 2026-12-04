import type { StatsResponse } from "@forkyou/shared";
import Link from "next/link";
import { useId } from "react";
import { formatDuration, percent } from "@/lib/format";
import { languageName } from "@/lib/languages";
import { editorName, moreLanguages } from "@/lib/profile";
import { Card, LanguageLogo, ProgressBar } from "../ui";

const title = "font-display text-[22px] font-extrabold tracking-[-0.02em]";
const time = "font-display text-sm font-bold tracking-[-0.02em] text-fg/80 tabular-nums";
const SHOWN = 4;

/** Your top four languages, each against the top one, then the rest in a sentence. */
export function Languages({ languages }: { languages: StatsResponse["languages"] }) {
  const heading = useId();
  const top = languages[0]?.seconds ?? 0;
  const more = moreLanguages(languages, SHOWN);
  return (
    <Card aria-labelledby={heading} className="flex flex-col gap-4">
      <h2 id={heading} className={title}>
        Languages
      </h2>
      {languages.length === 0 ? (
        <p className="m-0 text-[15px] text-muted">No languages yet.</p>
      ) : (
        <ul className="m-0 flex list-none flex-col gap-4 p-0">
          {languages.slice(0, SHOWN).map((l) => (
            <li key={l.language} className="grid grid-cols-[26px_minmax(0,1fr)] items-center gap-3">
              <LanguageLogo language={l.language} size={26} />
              <div className="flex min-w-0 flex-col gap-1.5">
                <div className="flex justify-between gap-3 text-[15px]">
                  <span className="truncate font-medium">{languageName(l.language)}</span>
                  <span className={time}>{formatDuration(l.seconds)}</span>
                </div>
                <ProgressBar
                  value={percent(l.seconds, top)}
                  label={`${languageName(l.language)}, compared with your top language`}
                />
              </div>
            </li>
          ))}
        </ul>
      )}
      {more && <p className="m-0 text-sm text-muted">{more}</p>}
    </Card>
  );
}

/** Your projects. They're never on the board or shown to anyone else (docs/extensions.md). */
export function Projects({ projects }: { projects: StatsResponse["projects"] }) {
  const heading = useId();
  return (
    <Card aria-labelledby={heading} className="flex flex-col gap-3.5">
      <h2 id={heading} className={title}>
        Projects
      </h2>
      {projects.length === 0 ? (
        <p className="m-0 text-[15px] text-muted">No projects yet.</p>
      ) : (
        <ul className="m-0 flex list-none flex-col gap-2 p-0">
          {projects.slice(0, SHOWN).map((p) => (
            <li
              key={p.project}
              className="flex items-center justify-between gap-3 rounded-xl bg-bg px-3 py-2.5"
            >
              <span className="truncate font-mono text-sm">{p.project}</span>
              <span className={time}>{formatDuration(p.seconds)}</span>
            </li>
          ))}
        </ul>
      )}
      {projects.length > SHOWN && (
        <p className="m-0 text-sm text-muted">
          +{projects.length - SHOWN} more,{" "}
          {formatDuration(projects.slice(SHOWN).reduce((sum, p) => sum + p.seconds, 0))} together
        </p>
      )}
      <p className="m-0 text-[13px] text-muted">
        Only you see these.{" "}
        <Link href="/settings#privacy" className="text-accent underline underline-offset-2">
          Turn project names off
        </Link>
      </p>
    </Card>
  );
}

/** Time per editor, and the lines you added and removed. */
export function EditorsAndLines({
  editors,
  lines,
}: {
  editors: StatsResponse["editors"];
  lines: StatsResponse["lines"];
}) {
  const heading = useId();
  const count = (n: number) => n.toLocaleString("en-GB");
  return (
    <Card aria-labelledby={heading} className="flex flex-col gap-4">
      <h2 id={heading} className={title}>
        Editors and lines
      </h2>
      {editors.length === 0 ? (
        <p className="m-0 text-[15px] text-muted">No editors yet.</p>
      ) : (
        <ul className="m-0 flex list-none flex-col gap-2 p-0">
          {editors.map((e) => (
            <li key={e.editor} className="flex justify-between gap-3 text-[15px]">
              <span className="font-medium">{editorName(e.editor)}</span>
              <span className={time}>{formatDuration(e.seconds)}</span>
            </li>
          ))}
        </ul>
      )}
      <dl className="m-0 flex gap-6">
        <div className="flex flex-col-reverse">
          <dt className="text-[13px] text-muted">lines added</dt>
          <dd className="m-0 font-display text-[28px] font-bold tracking-[-0.03em] text-accent tabular-nums">
            +{count(lines.added)}
          </dd>
        </div>
        <div className="flex flex-col-reverse">
          <dt className="text-[13px] text-muted">lines removed</dt>
          <dd className="m-0 font-display text-[28px] font-bold tracking-[-0.03em] text-fg/80 tabular-nums">
            −{count(lines.removed)}
          </dd>
        </div>
      </dl>
    </Card>
  );
}
