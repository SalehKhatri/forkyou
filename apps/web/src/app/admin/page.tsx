import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Overview } from "@/components/admin/overview";
import { RolePill } from "@/components/admin/role-pill";
import { getMe, getStaffOverview } from "@/lib/api.server";
import { cx } from "@/lib/cx";
import { pickTab, tabsFor } from "@/lib/staff-tabs";

export const metadata: Metadata = { title: "Staff", robots: { index: false } };

/**
 * Staff tools (ADR 0009). Anyone who isn't staff gets the ordinary 404, so the page doesn't
 * advertise itself. Each role sees exactly the tabs the API lets it read.
 */
export default async function StaffPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  const me = await getMe();
  const role = me?.staffRole ?? null;
  const tab = pickTab(role, (await searchParams).tab);
  if (!me || !role || !tab) notFound();

  return (
    <div className="flex flex-col gap-6 pt-3">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-2">
          <h1 className="font-display text-[clamp(38px,5vw,54px)] leading-none font-extrabold tracking-[-0.04em]">
            Staff
          </h1>
          <p className="m-0 flex flex-wrap items-center gap-2 text-base text-muted">
            Signed in as <strong className="font-semibold text-fg">{me.username}</strong>
            <RolePill role={role} />
            You can act on accounts ranked below you.
          </p>
        </div>
        <p className="m-0 text-[13px] text-muted">Every action is recorded in the audit log.</p>
      </div>

      <nav
        aria-label="Staff sections"
        className="flex gap-6.5 overflow-x-auto border-b border-border"
      >
        {tabsFor(role).map((t) => (
          <Link
            key={t.id}
            href={`/admin?tab=${t.id}`}
            aria-current={t.id === tab.id ? "page" : undefined}
            className={cx(
              "-mb-px inline-flex min-h-11 items-center border-b-2 px-1 text-[15px] font-semibold whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
              t.id === tab.id
                ? "border-accent text-fg"
                : "border-transparent text-muted hover:text-fg",
            )}
          >
            {t.label}
          </Link>
        ))}
      </nav>

      {tab.id === "overview" && <Overview data={await getStaffOverview()} />}
    </div>
  );
}
