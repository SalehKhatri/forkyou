import { type Capability, can, type StaffRole } from "@forkyou/shared";

export type StaffTab = { id: string; label: string; capability: Capability };

/**
 * The staff page's tabs, in order, each with the capability it needs (ADR 0009). Only tabs that
 * are built are listed, so no tab ever opens onto nothing.
 */
export const STAFF_TABS: StaffTab[] = [
  { id: "overview", label: "Overview", capability: "review" },
  { id: "review", label: "Review queue", capability: "review" },
  { id: "accounts", label: "Accounts", capability: "review" },
  { id: "hidden", label: "Hidden", capability: "review" },
  { id: "audit", label: "Audit log", capability: "readAudit" },
  { id: "staff", label: "Staff", capability: "viewStaff" },
];

/** The tabs a role may see: exactly what the API lets it read. */
export function tabsFor(role: StaffRole | null): StaffTab[] {
  return STAFF_TABS.filter((t) => can(role, t.capability));
}

/** The tab to show for `?tab=`: the first one when it's missing, unknown or not yours. */
export function pickTab(role: StaffRole | null, raw: string | undefined): StaffTab | null {
  const tabs = tabsFor(role);
  return tabs.find((t) => t.id === raw) ?? tabs[0] ?? null;
}

export const ROLE_LABEL: Record<StaffRole, string> = {
  moderator: "Moderator",
  admin: "Admin",
  super_admin: "Super admin",
};
