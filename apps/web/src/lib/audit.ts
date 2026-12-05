import { type AuditEntry, STAFF_ROLES, type StaffRole } from "@forkyou/shared";
import { ROLE_LABEL } from "./staff-tabs";

const MONTH = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

const role = (value: unknown): string =>
  typeof value === "string" && (STAFF_ROLES as readonly string[]).includes(value)
    ? ROLE_LABEL[value as StaffRole].toLowerCase()
    : "staff";

const text = (value: unknown): string | null => (typeof value === "string" && value ? value : null);

/**
 * One audit entry as a sentence: "ada" "hid" "rook" "from the board", with a detail line when
 * there's more to say. Deleted accounts read "a deleted account". An action this version doesn't
 * know is shown by its name, so nothing is ever left out.
 */
export function describeAudit(entry: AuditEntry): {
  actor: string;
  verb: string;
  target: string;
  /** What follows the target, if anything: "from the board", "as a moderator". */
  after: string;
  detail: string | null;
} {
  const d = entry.details;
  const actor = entry.actor ?? "a deleted account";
  const target = entry.target ?? "a deleted account";
  const say = (verb: string, after = "", detail: string | null = null) => ({
    actor,
    verb,
    target,
    after,
    detail,
  });
  switch (entry.action) {
    case "leaderboard.hide": {
      const reason = text(d.reason);
      const seen = d.showReason ? "shown" : "not shown";
      return say("hid", "from the board", reason ? `Reason, ${seen} to them: “${reason}”` : null);
    }
    case "leaderboard.show": {
      const reason = text(d.previousReason);
      return say("put", "back on the board", reason ? `The reason was: “${reason}”` : null);
    }
    case "review.dismiss": {
      const note = text(d.note);
      return say("dismissed the review of", "", note ? `“${note}”` : null);
    }
    case "keys.revoke": {
      const n = typeof d.count === "number" ? d.count : 0;
      return say(`revoked ${n === 1 ? "1 API key" : `${n} API keys`} of`);
    }
    case "staff.appoint":
      return d.previousRole
        ? say("made", aRole(d.role), `Was ${aRole(d.previousRole)}.`)
        : say("appointed", `as ${aRole(d.role)}`);
    case "staff.remove":
      return say("removed", "from staff", d.previousRole ? `Was ${aRole(d.previousRole)}.` : null);
    default:
      return say(entry.action);
  }
}

function aRole(value: unknown): string {
  const r = role(value);
  return `${/^[aeiou]/.test(r) ? "an" : "a"} ${r}`;
}

/** "Today 06:02", "Yesterday 22:10", "28 Nov 14:31", in UTC like the rest of the staff pages. */
export function auditTime(iso: string, now: Date): string {
  const at = new Date(iso);
  const day = (d: Date) => d.toISOString().slice(0, 10);
  const time = at.toISOString().slice(11, 16);
  if (day(at) === day(now)) return `Today ${time}`;
  if (day(at) === day(new Date(now.getTime() - 86_400_000))) return `Yesterday ${time}`;
  const year = at.getUTCFullYear() === now.getUTCFullYear() ? "" : ` ${at.getUTCFullYear()}`;
  return `${at.getUTCDate()} ${MONTH[at.getUTCMonth()]}${year} ${time}`;
}
