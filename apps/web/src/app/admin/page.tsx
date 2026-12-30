import { can } from "@forkyou/shared";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { AccountCard } from "@/components/admin/account-card";
import { AccountSearch } from "@/components/admin/account-search";
import { AuditLog } from "@/components/admin/audit-log";
import { HiddenList } from "@/components/admin/hidden-list";
import { Overview } from "@/components/admin/overview";
import { ReviewQueue } from "@/components/admin/review-queue";
import { RolePill } from "@/components/admin/role-pill";
import { SignupSources } from "@/components/admin/signup-sources";
import { StaffMembers } from "@/components/admin/staff-members";
import { Card } from "@/components/ui";
import {
  getAuditPage,
  getHiddenAccounts,
  getMe,
  getRecentStaffUsers,
  getReviewQueue,
  getSignupSources,
  getStaffMembers,
  getStaffOverview,
  getStaffUser,
} from "@/lib/api.server";
import { cx } from "@/lib/cx";
import { pickTab, tabsFor } from "@/lib/staff-tabs";

export const metadata: Metadata = { title: "Staff", robots: { index: false } };

/**
 * Staff tools (ADR 0024). Anyone who isn't staff gets the ordinary 404, so the page doesn't
 * advertise itself. Each role sees exactly the tabs the API lets it read.
 */
export default async function StaffPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string; user?: string }>;
}) {
  const params = await searchParams;
  const me = await getMe();
  const role = me?.staffRole ?? null;
  const tab = pickTab(role, params.tab);
  if (!me || !role || !tab) notFound();
  if (me.welcomed === false) redirect("/welcome");
  // The queue's length goes on its tab, so it's read on every staff page (cached for a minute).
  const queue = await getReviewQueue();
  const lookup = tab.id === "accounts" ? (params.user ?? "").trim() : "";
  const [account, recent] =
    tab.id === "accounts"
      ? await Promise.all([lookup ? getStaffUser(lookup) : null, getRecentStaffUsers()])
      : [null, []];
  // One clock for the render, so "seen 5 minutes ago" matches when the page hydrates.
  const now = new Date().toISOString();

  return (
    <div className="flex flex-col gap-6 pt-3">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-2">
          <h1 className="font-display text-[clamp(38px,5vw,54px)] leading-none font-extrabold tracking-[-0.04em]">
            Staff
          </h1>
          <p className="m-0 flex flex-wrap items-center gap-2 text-base text-muted">
            Signed in as <strong className="font-semibold text-fg">{me.username}</strong>
            <RolePill staffRole={role} />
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
            {t.id === "review" && (
              <span
                className={cx(
                  "ml-2 inline-grid h-5.5 min-w-5.5 place-items-center rounded-full px-1.5 text-xs font-bold",
                  queue.length > 0 ? "bg-win text-win-fg" : "bg-surface-2 text-fg/80",
                )}
              >
                {queue.length}
                <span className="sr-only"> waiting</span>
              </span>
            )}
          </Link>
        ))}
      </nav>

      {tab.id === "overview" && <OverviewTab />}
      {tab.id === "review" && <ReviewQueue entries={queue} />}
      {tab.id === "hidden" && <HiddenList accounts={await getHiddenAccounts()} />}
      {tab.id === "audit" && <AuditLog first={await getAuditPage()} now={now} />}
      {tab.id === "staff" && (
        <StaffMembers
          members={await getStaffMembers()}
          canManage={can(role, "manageStaff")}
          now={now}
        />
      )}
      {tab.id === "accounts" && (
        <div className="flex flex-col gap-4">
          <AccountSearch recent={recent} openUsername={account?.username ?? null} now={now} />
          {lookup &&
            (account ? (
              <AccountCard
                key={account.username}
                user={account}
                me={{ username: me.username, role }}
                now={now}
              />
            ) : (
              <Card role="status" className="text-[15px]">
                No account called <strong>{lookup}</strong>.
              </Card>
            ))}
        </div>
      )}
    </div>
  );
}

async function OverviewTab() {
  const [overview, sources] = await Promise.all([getStaffOverview(), getSignupSources()]);
  return (
    <>
      <Overview data={overview} />
      <SignupSources data={sources} />
    </>
  );
}
