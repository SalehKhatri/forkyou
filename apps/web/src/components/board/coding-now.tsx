import type { OnlineUser } from "@forkyou/shared";
import { languageName } from "@/lib/languages";
import { Avatar, Card, LanguageLogo, OnlineDot } from "../ui";

const SHOWN = 8;

/**
 * Who's coding right now: only people who choose to show it, with their language only if they
 * allow that too (the API already leaves the rest out).
 */
export function CodingNow({ count, users }: { count: number; users: OnlineUser[] }) {
  const more = count - Math.min(users.length, SHOWN);
  return (
    <Card aria-labelledby="coding-now" className="flex flex-col gap-3.5 p-5.5">
      <h2 id="coding-now" className="flex items-center gap-2 text-base font-bold">
        <span aria-hidden className="flex">
          <OnlineDot />
        </span>
        Coding right now
        <span className="ml-auto font-display text-lg text-accent tabular-nums">{count}</span>
      </h2>
      {users.length === 0 ? (
        <p className="m-0 text-[15px] text-muted">Nobody's coding right now.</p>
      ) : (
        <ul className="m-0 flex list-none flex-col gap-2.5 p-0">
          {users.slice(0, SHOWN).map((u) => (
            <li key={u.username}>
              <CodingNowRow username={u.username} avatarUrl={u.avatarUrl} language={u.language} />
            </li>
          ))}
        </ul>
      )}
      {more > 0 && <p className="m-0 text-sm text-muted">and {more} more</p>}
      <p className="m-0 text-[13px] text-muted">
        Only people who choose to show it, and their language only if they allow it.
      </p>
    </Card>
  );
}

/** One person on the "Coding right now" list. Their language only appears if they allow it. */
export function CodingNowRow({
  username,
  avatarUrl,
  language,
}: {
  username: string;
  avatarUrl: string | null;
  language: string | null;
}) {
  return (
    <span className="flex items-center gap-2.5">
      <Avatar src={avatarUrl} name={username} size={30} />
      <span className="min-w-0 flex-1 truncate text-[15px] font-medium">{username}</span>
      {language && (
        <span className="flex items-center gap-1.5 text-[13px] text-muted">
          <LanguageLogo language={language} size={16} />
          {languageName(language)}
        </span>
      )}
    </span>
  );
}
