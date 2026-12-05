import { outranks, type ReviewFlag, type StaffRole } from "@forkyou/shared";
import { formatDuration } from "./format";

const WEEKDAY = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTH = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function utcDay(iso: string): string {
  const d = new Date(iso);
  return `${WEEKDAY[d.getUTCDay()]} ${d.getUTCDate()} ${MONTH[d.getUTCMonth()]}`;
}

function utcTime(iso: string): string {
  return new Date(iso).toISOString().slice(11, 16);
}

/** How a review flag reads: its kind, then what was seen, in UTC so every staff member agrees. */
export function flagText(flag: ReviewFlag): { title: string; text: string } {
  if (flag.kind === "no_breaks") {
    return {
      title: "No breaks:",
      text: `${formatDuration(flag.seconds)} straight, ${utcDay(flag.from)}, ${utcTime(flag.from)} to ${utcTime(flag.to)} UTC`,
    };
  }
  return {
    title: "Sudden jump:",
    text: `${formatDuration(flag.weekSeconds)} this week, usually ${formatDuration(flag.baselineWeekSeconds)}`,
  };
}

const ARTICLE: Record<StaffRole, string> = {
  moderator: "a moderator",
  admin: "an admin",
  super_admin: "a super admin",
};

/**
 * Whether you may act on an account, as the API decides it (ADR 0009): only on accounts ranked
 * strictly below you, so never on yourself or a peer. When you can't, a sentence saying why.
 */
export function actOn(
  me: { username: string; role: StaffRole },
  target: { username: string; staffRole: StaffRole | null },
): { allowed: true } | { allowed: false; why: string } {
  if (me.username === target.username) {
    return { allowed: false, why: "This is your own account. Staff can't act on themselves." };
  }
  if (target.staffRole === null || outranks(me.role, target.staffRole)) return { allowed: true };
  const where = target.staffRole === me.role ? "like you" : "ranked above you";
  return {
    allowed: false,
    why: `${target.username} is ${ARTICLE[target.staffRole]}, ${where}. Staff can only act on accounts ranked below them.`,
  };
}
