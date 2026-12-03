import type { ApiKey } from "@forkyou/shared";
import type { EmberLine } from "./ember";
import { formatAgo } from "./format";

const DAY_MS = 86_400_000;
/** A key that hasn't uploaded for this long is probably on a machine you no longer use. */
const STALE_DAYS = 60;
/** A key created this long ago and never used was probably never set up. */
const UNUSED_DAYS = 7;

/**
 * What Ember says next to your API keys, worked out from the keys themselves (docs/brand.md:
 * her lines come from your real numbers). The first line is the most useful one.
 */
export function editorTips(keys: ApiKey[], now: Date): EmberLine[] {
  if (keys.length === 0) {
    return [
      {
        mood: "sleep",
        text: "No keys yet. Create one, then paste it in VS Code with ForkYou: Configure API Key.",
      },
    ];
  }

  const age = (iso: string) => (now.getTime() - new Date(iso).getTime()) / DAY_MS;
  const lines: EmberLine[] = [];

  const recent = keys
    .filter((k) => k.lastUsedAt && age(k.lastUsedAt) < 1)
    .sort((a, b) => (b.lastUsedAt ?? "").localeCompare(a.lastUsedAt ?? ""))[0];
  if (recent?.lastUsedAt) {
    lines.push({
      mood: "focus",
      text: `${recent.name} uploaded ${formatAgo(recent.lastUsedAt, now)}.`,
    });
  }

  const stale = keys
    .filter((k) => k.lastUsedAt && age(k.lastUsedAt) >= STALE_DAYS)
    .sort((a, b) => (a.lastUsedAt ?? "").localeCompare(b.lastUsedAt ?? ""))[0];
  if (stale?.lastUsedAt) {
    lines.push({
      mood: "sleep",
      text: `${stale.name} last uploaded ${formatAgo(stale.lastUsedAt, now)}. Revoke it if that machine is gone.`,
    });
  }

  const unused = keys.find((k) => !k.lastUsedAt && age(k.createdAt) >= UNUSED_DAYS);
  if (unused) {
    lines.push({
      mood: "sleep",
      text: `${unused.name} has never been used. Revoke it if you don't need it.`,
    });
  }

  lines.push({ mood: "happy", text: "One key per editor. Lose a laptop, revoke just that one." });
  return lines;
}
