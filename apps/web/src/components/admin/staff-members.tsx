"use client";

import { APPOINTABLE_STAFF_ROLES, type StaffMember, type StaffUserListItem } from "@forkyou/shared";
import { type FormEvent, useId, useState } from "react";
import { api } from "@/lib/api.client";
import { formatAgo } from "@/lib/format";
import { ROLE_LABEL } from "@/lib/staff-tabs";
import { Avatar, Button, Card, Notice, Pill, Select } from "../ui";
import { RolePill } from "./role-pill";
import { useAccountSearch } from "./use-account-search";

type Appointable = (typeof APPOINTABLE_STAFF_ROLES)[number];
const path = (username: string) => `/v1/staff/members/${encodeURIComponent(username)}`;
const aRole = (role: Appointable) => (role === "admin" ? "an admin" : "a moderator");

type StaffMembersProps = {
  /** The staff you may see: everyone ranked at or below you (ADR 0013). */
  members: StaffMember[];
  /** Super admins appoint, change and remove staff; everyone else only sees the list. */
  canManage: boolean;
  /** The server's clock for this render, so "5 minutes ago" matches after hydration. */
  now: string;
};

/**
 * Who's on staff (ADR 0009, 0013). Everyone sees the staff ranked at or below them; super admins
 * also appoint, change and remove them. Super admins come from the server's config, so nobody can
 * grant or remove them here.
 */
export function StaffMembers({ members, canManage, now }: StaffMembersProps) {
  const [list, setList] = useState(members);
  const [removing, setRemoving] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  async function run(what: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await what();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const upsert = (m: StaffMember) =>
    setList((all) =>
      all.some((x) => x.username === m.username)
        ? all.map((x) => (x.username === m.username ? m : x))
        : [...all, m],
    );

  const setRole = (username: string, role: Appointable) =>
    run(async () => {
      upsert(
        await api<StaffMember>(path(username), { method: "PUT", body: JSON.stringify({ role }) }),
      );
      setDone(`${username} is now ${aRole(role)}.`);
    });

  const remove = (username: string) =>
    run(async () => {
      await api(path(username), { method: "DELETE" });
      setList((all) => all.filter((m) => m.username !== username));
      setRemoving(null);
      setDone(`${username} was removed from staff.`);
    });

  const appoint = (username: string, role: Appointable) =>
    run(async () => {
      const m = await api<StaffMember>(path(username), {
        method: "PUT",
        body: JSON.stringify({ role }),
      });
      upsert(m);
      setDone(`${m.username} was appointed as ${aRole(role)}.`);
    });

  return (
    <div className="flex flex-col gap-4">
      <p className="m-0 max-w-200 text-base text-muted">
        {canManage
          ? "Roles are fixed: moderators review and hide, admins also revoke keys and read the audit log. Super admins are set in the server's configuration, so nobody can grant or remove them here."
          : "The staff ranked at or below you. Only super admins appoint, change or remove staff."}
      </p>
      {error && (
        <Notice tone="danger" role="alert">
          {error}
        </Notice>
      )}
      <p role="status" className="m-0 empty:hidden">
        {done}
      </p>
      <Card className="px-5.5 py-2">
        <ul aria-label="Staff members" className="m-0 list-none p-0">
          {list.map((m) => (
            <li
              key={m.username}
              className="flex flex-wrap items-center gap-x-4 gap-y-2.5 border-b border-surface-2 py-3.5 last:border-0"
            >
              <Avatar src={m.avatarUrl} name={m.username} size={36} />
              <span className="min-w-0 flex-[1_1_160px] truncate text-[15px] font-semibold">
                {m.username}
              </span>
              {!canManage || m.role === "super_admin" ? (
                <>
                  <RolePill staffRole={m.role} />
                  {m.role === "super_admin" && (
                    <span className="text-[13px] text-muted">from server config</span>
                  )}
                </>
              ) : removing === m.username ? (
                <span className="flex flex-wrap items-center gap-2 text-sm">
                  Remove {m.username} from staff?
                  <Button size="sm" variant="danger" busy={busy} onClick={() => remove(m.username)}>
                    Remove
                  </Button>
                  <Button size="sm" variant="quiet" onClick={() => setRemoving(null)}>
                    Cancel
                  </Button>
                </span>
              ) : (
                <>
                  <Select
                    label={<span className="sr-only">Role for {m.username}</span>}
                    value={m.role}
                    disabled={busy}
                    onChange={(e) => setRole(m.username, e.target.value as Appointable)}
                    className="min-w-38"
                  >
                    {APPOINTABLE_STAFF_ROLES.map((r) => (
                      <option key={r} value={r}>
                        {ROLE_LABEL[r]}
                      </option>
                    ))}
                  </Select>
                  <Button
                    size="sm"
                    variant="danger-soft"
                    onClick={() => setRemoving(m.username)}
                    aria-label={`Remove ${m.username} from staff`}
                  >
                    Remove
                  </Button>
                </>
              )}
            </li>
          ))}
          {list.length === 0 && <li className="py-4 text-[15px] text-muted">Nobody yet.</li>}
        </ul>
        {canManage && <AppointForm busy={busy} now={now} onAppoint={appoint} />}
      </Card>
    </div>
  );
}

/**
 * Appointing someone: find them with the account search, check it's the right account, then pick
 * the role. Nothing is saved until "Appoint".
 */
function AppointForm({
  busy,
  now,
  onAppoint,
}: {
  busy: boolean;
  now: string;
  onAppoint: (username: string, role: Appointable) => Promise<void>;
}) {
  const inputId = useId();
  const [query, setQuery] = useState("");
  const [picked, setPicked] = useState<StaffUserListItem | null>(null);
  const [role, setRole] = useState<Appointable>("moderator");
  const { results, error } = useAccountSearch(query);
  const at = new Date(now);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!picked) return;
    await onAppoint(picked.username, role);
    setPicked(null);
    setQuery("");
  }

  const already = picked?.staffRole === role;
  return (
    <form onSubmit={submit} className="flex flex-col gap-3 border-t border-border py-4.5">
      <h3 className="text-[15px] font-bold">Appoint someone</h3>
      {!picked ? (
        <>
          <label htmlFor={inputId} className="sr-only">
            Find the account to appoint
          </label>
          <input
            id={inputId}
            type="search"
            placeholder="Find their account by GitHub username"
            autoComplete="off"
            spellCheck={false}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="min-h-11 w-full rounded-xl border border-field bg-surface px-3.5 text-[15px] text-fg placeholder:text-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          />
          {error && (
            <Notice tone="danger" role="alert">
              {error}
            </Notice>
          )}
          {query.trim() !== "" && (
            <ul
              aria-label="Matching accounts"
              className="m-0 flex max-h-72 list-none flex-col gap-1 overflow-y-auto p-0"
            >
              {results.map((u) => (
                <li key={u.username}>
                  <button
                    type="button"
                    onClick={() => setPicked(u)}
                    className="flex w-full cursor-pointer items-center gap-3 rounded-xl px-3 py-2 text-left hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                  >
                    <Avatar src={u.avatarUrl} name={u.username} size={28} />
                    <span className="min-w-0 flex-1 truncate text-[15px] font-semibold">
                      {u.username}
                    </span>
                    {u.staffRole && <RolePill staffRole={u.staffRole} />}
                  </button>
                </li>
              ))}
              {results.length === 0 && (
                <li className="px-3 py-2 text-[15px] text-muted">
                  No account matches. They need to have signed in to ForkYou once.
                </li>
              )}
            </ul>
          )}
        </>
      ) : (
        <>
          {/* The account to appoint, to check before anything is saved. */}
          <div
            aria-live="polite"
            className="flex flex-wrap items-center gap-3 rounded-2xl bg-bg px-4 py-3"
          >
            <Avatar src={picked.avatarUrl} name={picked.username} size={40} />
            <div className="flex min-w-0 flex-1 flex-col">
              <span className="truncate text-base font-bold">{picked.username}</span>
              <span className="text-[13px] text-muted">
                {picked.lastSeenAt ? `seen ${formatAgo(picked.lastSeenAt, at)}` : "never seen"}
              </span>
            </div>
            {picked.staffRole ? <RolePill staffRole={picked.staffRole} /> : <Pill>Not staff</Pill>}
            {picked.hidden && <Pill tone="danger">Hidden</Pill>}
            {/* type="button": inside the form, a plain button would submit and appoint. */}
            <Button type="button" size="sm" variant="quiet" onClick={() => setPicked(null)}>
              Change
            </Button>
          </div>
          <div className="flex flex-wrap items-end gap-2.5">
            <Select
              label="Role"
              value={role}
              onChange={(e) => setRole(e.target.value as Appointable)}
              className="min-w-38"
            >
              {APPOINTABLE_STAFF_ROLES.map((r) => (
                <option key={r} value={r}>
                  {ROLE_LABEL[r]}
                </option>
              ))}
            </Select>
            <Button
              type="submit"
              variant="primary"
              busy={busy}
              disabled={already || picked.staffRole === "super_admin"}
            >
              Appoint {picked.username}
            </Button>
          </div>
          {already && (
            <p className="m-0 text-[13px] text-muted">
              {picked.username} is already {aRole(role)}.
            </p>
          )}
        </>
      )}
    </form>
  );
}
