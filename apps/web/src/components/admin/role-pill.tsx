import type { StaffRole } from "@forkyou/shared";
import { ROLE_LABEL } from "@/lib/staff-tabs";
import { Pill } from "../ui";

const TONE: Record<StaffRole, string> = {
  super_admin: "bg-led text-win",
  admin: "bg-accent-soft text-accent",
  moderator: "bg-surface-2 text-fg/80",
};

/** A staff role as a pill: super admins on the LED black with amber, admins cyan, moderators grey. */
export function RolePill({ role }: { role: StaffRole }) {
  return <Pill className={`font-bold tracking-[0.02em] ${TONE[role]}`}>{ROLE_LABEL[role]}</Pill>;
}
