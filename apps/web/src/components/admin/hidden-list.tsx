"use client";

import type { HiddenAccount } from "@forkyou/shared";
import Link from "next/link";
import { useState } from "react";
import { api } from "@/lib/api.client";
import { formatDate } from "@/lib/format";
import { Button, Card, Notice } from "../ui";

/** Accounts staff took off the public board, with "Show again". Their stats still count for them. */
export function HiddenList({ accounts }: { accounts: HiddenAccount[] }) {
  const [left, setLeft] = useState(accounts);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  async function show(username: string) {
    setBusy(username);
    setError(null);
    try {
      await api(`/v1/staff/users/${encodeURIComponent(username)}/leaderboard-hidden`, {
        method: "DELETE",
      });
      setLeft((all) => all.filter((a) => a.username !== username));
      setDone(`${username} is back on the board.`);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <p className="m-0 text-base text-muted">
        Accounts staff took off the public board. Their stats still count for them.
      </p>
      {error && (
        <Notice tone="danger" role="alert">
          {error}
        </Notice>
      )}
      <p role="status" className="m-0 empty:hidden">
        {done}
      </p>
      <Card className="overflow-x-auto px-5.5 pt-4 pb-1.5">
        {left.length === 0 ? (
          <p className="m-0 py-4 text-[15px] text-muted">No hidden accounts.</p>
        ) : (
          <table className="w-full min-w-180 border-collapse text-left text-sm">
            <caption className="sr-only">Hidden accounts</caption>
            <thead className="font-mono text-xs text-muted">
              <tr className="border-b border-border">
                <th scope="col" className="pb-2.5 font-medium">
                  Account
                </th>
                <th scope="col" className="pb-2.5 font-medium">
                  Hidden
                </th>
                <th scope="col" className="pb-2.5 font-medium">
                  Reason
                </th>
                <th scope="col" className="pb-2.5 font-medium">
                  They see it
                </th>
                <th scope="col" className="pb-2.5">
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {left.map((a) => (
                <tr key={a.username} className="border-b border-surface-2 last:border-0">
                  <td className="py-3.5 font-semibold">
                    <Link
                      href={`/admin?tab=accounts&user=${encodeURIComponent(a.username)}`}
                      className="hover:underline"
                    >
                      {a.username}
                    </Link>
                  </td>
                  <td className="py-3.5 text-muted">{formatDate(a.hiddenAt)}</td>
                  <td className="py-3.5 pr-4">
                    {a.reason ?? <span className="text-muted">No reason given</span>}
                  </td>
                  <td className="py-3.5">{a.reasonVisible ? "Yes" : "No"}</td>
                  <td className="py-3.5 text-right">
                    <Button
                      size="sm"
                      busy={busy === a.username}
                      onClick={() => show(a.username)}
                      aria-label={`Show ${a.username} on the board again`}
                    >
                      Show again
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
    </div>
  );
}
