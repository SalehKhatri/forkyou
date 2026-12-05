"use client";

import type { StaffUserListItem } from "@forkyou/shared";
import { useEffect, useState } from "react";
import { api } from "@/lib/api.client";

// One shared empty list: a fresh `[]` default would change on every render and re-run the search.
const NONE: StaffUserListItem[] = [];

/** How long to wait after the last keystroke before searching. */
export const SEARCH_DELAY_MS = 250;

/**
 * Staff account search as you type (ADR 0009: looking isn't acting). Waits for a pause, ignores
 * case, and drops answers to searches that have since changed. An empty query gives `fallback`.
 */
export function useAccountSearch(query: string, fallback: StaffUserListItem[] = NONE) {
  const [results, setResults] = useState(fallback);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const q = query.trim();
    if (!q) {
      setResults(fallback);
      setError(null);
      return;
    }
    let cancelled = false;
    const timer = setTimeout(() => {
      api<StaffUserListItem[]>(`/v1/staff/users?q=${encodeURIComponent(q)}`)
        .then((found) => {
          if (cancelled) return;
          setResults(found);
          setError(null);
        })
        .catch((e: Error) => {
          if (!cancelled) setError(e.message);
        });
    }, SEARCH_DELAY_MS);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query, fallback]);

  return { results, error };
}
