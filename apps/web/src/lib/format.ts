/** 0 -> "0m", 59 -> "0m", 3720 -> "1h 2m", 90000 -> "25h 0m". Hours never roll into days. */
export function formatDuration(totalSeconds: number): string {
  const minutes = Math.floor(Math.max(0, totalSeconds) / 60);
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}

/**
 * Big totals in whole hours, as the staff overview shows them: 3600 * 1842 -> "1,842h". Under 10
 * hours it keeps the minutes ("1h 45m"), so small totals that differ don't all read "2h".
 */
export function formatHours(totalSeconds: number): string {
  if (totalSeconds < 10 * 3600) return formatDuration(totalSeconds);
  return `${Math.round(totalSeconds / 3600).toLocaleString("en-GB")}h`;
}

/** Share of `part` in `total` as a whole percentage, safe for total = 0. */
export function percent(part: number, total: number): number {
  return total > 0 ? Math.round((part / total) * 100) : 0;
}

const DAY_MS = 86_400_000;

/** "12 Mar 2026". UTC, so the server's render and the browser's agree. */
export function formatDate(iso: string): string {
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(iso));
}

/** "March 2026", for "joined March 2026". */
export function formatMonthYear(iso: string): string {
  return new Intl.DateTimeFormat("en-GB", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(iso));
}

/**
 * How long ago `iso` was, in the largest unit that fits: "just now", "4 minutes ago",
 * "3 hours ago", "yesterday", "6 days ago", "2 months ago". Pass `now` from the server so
 * the first render matches on both sides.
 */
export function formatAgo(iso: string, now: Date): string {
  const ms = Math.max(0, now.getTime() - new Date(iso).getTime());
  const minutes = Math.floor(ms / 60_000);
  const plural = (n: number, unit: string) => `${n} ${unit}${n === 1 ? "" : "s"} ago`;
  if (minutes < 1) return "just now";
  if (minutes < 60) return plural(minutes, "minute");
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return plural(hours, "hour");
  const days = Math.floor(ms / DAY_MS);
  if (days === 1) return "yesterday";
  if (days < 30) return plural(days, "day");
  const months = Math.floor(days / 30);
  if (months < 12) return plural(months, "month");
  return plural(Math.floor(days / 365), "year");
}
