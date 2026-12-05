"use client";

import type { AuditPage } from "@forkyou/shared";
import { useState } from "react";
import { api } from "@/lib/api.client";
import { auditTime, describeAudit } from "@/lib/audit";
import { Button, Card, Notice } from "../ui";

/** Every staff action, newest first, 50 at a time. Entries can't be edited or deleted. */
export function AuditLog({ first, now }: { first: AuditPage; now: string }) {
  const [entries, setEntries] = useState(first.entries);
  const [next, setNext] = useState(first.next);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const at = new Date(now);

  async function older() {
    if (!next) return;
    setBusy(true);
    setError(null);
    try {
      const page = await api<AuditPage>(
        `/v1/staff/audit?limit=50&before=${encodeURIComponent(next)}`,
      );
      setEntries((all) => [...all, ...page.entries]);
      setNext(page.next);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <p className="m-0 text-base text-muted">
        Every staff action, newest first. Entries can't be edited or deleted.
      </p>
      <Card className="px-5.5 py-2">
        {entries.length === 0 ? (
          <p className="m-0 py-4 text-[15px] text-muted">
            Nothing yet. Staff actions appear here as they happen.
          </p>
        ) : (
          <ol aria-label="Audit log" className="m-0 list-none p-0">
            {entries.map((e) => {
              const a = describeAudit(e);
              return (
                <li
                  key={e.id}
                  className="grid gap-x-4.5 gap-y-1 border-b border-surface-2 py-4 last:border-0 sm:grid-cols-[130px_minmax(0,1fr)]"
                >
                  <time dateTime={e.createdAt} className="font-mono text-[13px] text-muted">
                    {auditTime(e.createdAt, at)}
                  </time>
                  <div className="flex min-w-0 flex-col gap-1">
                    <span className="text-[15px]">
                      <strong>{a.actor}</strong> {a.verb} <strong>{a.target}</strong>
                      {a.after && ` ${a.after}`}
                    </span>
                    {a.detail && <span className="text-sm text-muted">{a.detail}</span>}
                  </div>
                </li>
              );
            })}
          </ol>
        )}
        {error && (
          <Notice tone="danger" role="alert" className="my-3">
            {error}
          </Notice>
        )}
        {next && (
          <div className="py-4">
            <Button busy={busy} onClick={older}>
              Older entries
            </Button>
          </div>
        )}
      </Card>
    </div>
  );
}
