"use client";

import { can, type StaffRole, type StaffUser } from "@forkyou/shared";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { api } from "@/lib/api.client";
import { formatAgo, formatDate, formatDuration } from "@/lib/format";
import { actOn } from "@/lib/review";
import { Avatar, Button, Card, Notice, Pill } from "../ui";
import { HideForm } from "./hide-form";
import { RolePill } from "./role-pill";

type AccountCardProps = {
  user: StaffUser;
  me: { username: string; role: StaffRole };
  /** The server's clock for this render, so "2 hours ago" matches after hydration. */
  now: string;
};

const tile = "flex flex-col gap-1 rounded-[14px] bg-bg px-4 py-3.5";
const tileValue = "font-display text-[26px] font-bold tracking-[-0.03em] tabular-nums";

/**
 * One account, for review: times on each board window, API keys, the last 14 days, and what you
 * may do about it. Staff never see project names, API keys or tokens; the API leaves them out.
 */
export function AccountCard({ user, me, now }: AccountCardProps) {
  const router = useRouter();
  const [form, setForm] = useState<"hide" | "revoke" | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const act = actOn(me, user);
  const at = new Date(now);
  const days = user.stats.days.slice(-14);
  const most = Math.max(1, ...days.map((d) => d.seconds));

  async function run(what: () => Promise<unknown>, done: string) {
    setBusy(true);
    setError(null);
    try {
      await what();
      setStatus(done);
      setForm(null);
      router.refresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const path = `/v1/staff/users/${encodeURIComponent(user.username)}`;

  return (
    <Card aria-labelledby="account-name" className="flex flex-col gap-5 p-6">
      <div className="flex flex-wrap items-center gap-x-4.5 gap-y-3.5">
        <Avatar src={user.avatarUrl} name={user.username} size={56} />
        <div className="flex min-w-0 flex-[1_1_240px] flex-col gap-0.5">
          <h2
            id="account-name"
            className="flex flex-wrap items-center gap-2.5 font-display text-[22px] font-extrabold tracking-[-0.02em]"
          >
            {user.username}
            {user.staffRole && <RolePill staffRole={user.staffRole} />}
          </h2>
          <span className="text-[13px] text-muted">
            {user.name ? `${user.name} · ` : ""}joined {formatDate(user.createdAt)} · last seen{" "}
            {user.lastSeenAt ? formatAgo(user.lastSeenAt, at) : "never"}
          </span>
        </div>
        {user.leaderboard.hidden ? (
          <Pill tone="danger">Hidden from the board</Pill>
        ) : (
          <Pill tone="accent">On the board</Pill>
        )}
      </div>

      {user.leaderboard.hidden && user.leaderboard.reason && (
        <p className="m-0 rounded-[14px] bg-bg px-4 py-3 text-[15px]">
          <strong className="font-semibold">Reason:</strong> {user.leaderboard.reason}{" "}
          <span className="text-muted">
            ({user.leaderboard.reasonVisible ? "they can see it" : "not shown to them"})
          </span>
        </p>
      )}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className={tile}>
          <span className="text-[13px] text-muted">Last 24 hours</span>
          <span className={tileValue}>{formatDuration(user.recent.day)}</span>
        </div>
        <div className={tile}>
          <span className="text-[13px] text-muted">Last 7 days</span>
          <span className={tileValue}>{formatDuration(user.recent.week)}</span>
        </div>
        <div className={tile}>
          <span className="text-[13px] text-muted">Last 30 days</span>
          <span className={tileValue}>{formatDuration(user.recent.month)}</span>
        </div>
        <div className={tile}>
          <span className="text-[13px] text-muted">API keys</span>
          <span className={tileValue}>{user.apiKeys.active} active</span>
          <span className="text-[13px] text-muted">
            {user.apiKeys.lastUsedAt
              ? `last used ${formatAgo(user.apiKeys.lastUsedAt, at)}`
              : "never used"}
          </span>
        </div>
      </div>

      <div className="flex flex-col gap-2">
        <h3 className="text-[15px] font-bold">Each day, last 14 days</h3>
        <div
          role="img"
          aria-label={`Time each day, ${days.map((d) => `${formatDate(`${d.day}T00:00:00Z`)}: ${formatDuration(d.seconds)}`).join("; ")}`}
          className="flex h-22.5 items-end gap-1.25 border-b border-border"
        >
          {days.map((d) => (
            <span
              key={d.day}
              className="flex-1 rounded-t rounded-b-sm bg-accent/70"
              style={{ height: `${d.seconds > 0 ? Math.max(3, (d.seconds / most) * 100) : 0}%` }}
            />
          ))}
        </div>
      </div>

      {!act.allowed ? (
        <p role="note" className="m-0 rounded-[14px] bg-bg px-4 py-3.5 text-[15px]">
          {act.why}
        </p>
      ) : (
        <div className="flex flex-col gap-3 border-t border-border pt-4">
          <div className="flex flex-wrap items-center gap-2.5">
            {user.leaderboard.hidden ? (
              <Button
                variant="primary"
                busy={busy}
                onClick={() =>
                  run(
                    () => api(`${path}/leaderboard-hidden`, { method: "DELETE" }),
                    `${user.username} is back on the board.`,
                  )
                }
              >
                Show on the board again
              </Button>
            ) : (
              <Button variant="danger-soft" onClick={() => setForm("hide")}>
                Hide from board
              </Button>
            )}
            {can(me.role, "revokeKeys") ? (
              <Button
                variant="danger-soft"
                disabled={user.apiKeys.active === 0}
                onClick={() => setForm("revoke")}
              >
                Revoke all API keys
              </Button>
            ) : (
              <span className="text-[13px] text-muted">Revoking keys needs an admin.</span>
            )}
          </div>
          {form === "hide" && (
            <HideForm
              username={user.username}
              onDone={() => {
                setForm(null);
                setStatus(`${user.username} was hidden from the board.`);
                router.refresh();
              }}
              onCancel={() => setForm(null)}
            />
          )}
          {form === "revoke" && (
            <div className="flex flex-col gap-2.5 rounded-2xl bg-danger-soft p-4">
              <p className="m-0 text-[15px]">
                Revoke all {user.apiKeys.active} of {user.username}'s API keys? Their editors stop
                syncing at once, until they create a new key.
              </p>
              <div className="flex gap-2">
                <Button
                  variant="danger"
                  busy={busy}
                  onClick={() =>
                    run(
                      () => api(`${path}/revoke-keys`, { method: "POST" }),
                      `${user.username}'s API keys were revoked.`,
                    )
                  }
                >
                  Revoke {user.apiKeys.active === 1 ? "the key" : "all keys"}
                </Button>
                <Button variant="quiet" onClick={() => setForm(null)}>
                  Cancel
                </Button>
              </div>
            </div>
          )}
        </div>
      )}
      {error && (
        <Notice tone="danger" role="alert">
          {error}
        </Notice>
      )}
      <p role="status" className="m-0 text-[15px] font-medium empty:hidden">
        {status}
      </p>
      <p className="m-0 text-[13px] text-muted">
        Staff never see project names, API keys or tokens.
      </p>
    </Card>
  );
}
