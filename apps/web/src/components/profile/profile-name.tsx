// A display name never shows without the username (ADR 0032).

/** The display name with the username under it, or the username alone. */
export function ProfileName({
  username,
  displayName,
  id,
  className,
}: {
  username: string;
  displayName?: string | null;
  id?: string;
  className: string;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <h1 id={id} className={className}>
        {displayName ? <bdi>{displayName}</bdi> : username}
        {displayName && <span className="sr-only">, @{username}</span>}
      </h1>
      {displayName && (
        <p aria-hidden className="m-0 truncate font-mono text-[15px] text-muted">
          @{username}
        </p>
      )}
    </div>
  );
}

/** The heading's size for a name: longer names get smaller, so they wrap rather than get cut. */
export function nameSize(name: string): string {
  const length = [...name].length;
  if (length <= 12) return "text-[clamp(26px,7.5vw,34px)] sm:text-[clamp(34px,5vw,48px)]";
  if (length <= 24) return "text-[clamp(20px,6vw,34px)] sm:text-[clamp(28px,4vw,40px)]";
  return "text-[clamp(18px,5vw,26px)] sm:text-[clamp(28px,3vw,32px)]";
}
