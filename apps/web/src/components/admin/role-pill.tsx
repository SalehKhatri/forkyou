import type { StaffRole } from "@forkyou/shared";
import { ROLE_LABEL } from "@/lib/staff-tabs";
import { Pill } from "../ui";

const TONE: Record<StaffRole, string> = {
  // `!` because Pill's own tone sets a background and colour first.
  super_admin: "bg-led! text-win!",
  admin: "bg-accent-soft! text-accent!",
  moderator: "bg-surface-2! text-fg/80!",
};

/** A staff role as a pill: super admins on the LED black with amber, admins cyan, moderators grey. */
export function RolePill({ staffRole }: { staffRole: StaffRole }) {
  return (
    <Pill className={`font-bold tracking-[0.02em] ${TONE[staffRole]}`}>
      {ROLE_LABEL[staffRole]}
    </Pill>
  );
}
