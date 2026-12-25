"use client";

import type { FriendNotifications } from "@forkyou/shared";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api.client";
import { acceptedLine, onFriendsChanged, watchFriendEvents } from "@/lib/friend-events";
import { holdPageReady } from "@/lib/page-ready";

export type FriendToast = {
  key: string;
  text: string;
  username: string;
  avatarUrl: string | null;
};

/**
 * Live friend notifications for the header (ADR 0030): requests waiting, and toasts one at a time.
 * Every event also refreshes the page's server data.
 */
export function useFriendNotifications() {
  const [incoming, setIncoming] = useState(0);
  const [toasts, setToasts] = useState<FriendToast[]>([]);
  const router = useRouter();

  useEffect(() => {
    let alive = true;
    let queue = Promise.resolve();
    // The header's counts aren't in until the first catch-up: the page isn't ready before then.
    const ready = holdPageReady();
    async function catchUp() {
      const n = await api<FriendNotifications>("/v1/friends/notifications").catch(() => null);
      if (!alive || !n) return;
      setIncoming(n.incoming);
      const usernames = n.accepted.map((a) => a.username);
      const text = acceptedLine(usernames);
      const first = n.accepted[0];
      if (!text || !first) return;
      setToasts((t) => [...t, { key: `accepted:${usernames.join(",")}`, text, ...first }]);
      // If this fails they show again next time, which beats never showing them.
      await api("/v1/friends/notifications/seen", {
        method: "POST",
        body: JSON.stringify({ usernames }),
      }).catch(() => {});
    }
    // Acceptances come only from catch-ups: when the stream is ready, after each event and after
    // your own changes. One at a time, each after the last marked its own seen, so a race never
    // shows one twice.
    const catchUpInTurn = () => {
      queue = queue.then(catchUp).finally(ready);
    };
    const stopWatching = watchFriendEvents({
      onReady: catchUpInTurn,
      onEvent: (type, { username, avatarUrl }) => {
        if (type === "friend_request") {
          setToasts((t) => [
            ...t,
            {
              key: `request:${username}:${Date.now()}`,
              text: `${username} sent you a friend request.`,
              username,
              avatarUrl,
            },
          ]);
        }
        catchUpInTurn();
        router.refresh();
      },
    });
    const stopHearing = onFriendsChanged(catchUpInTurn);
    return () => {
      alive = false;
      ready();
      stopWatching();
      stopHearing();
    };
  }, [router]);

  const dismiss = useCallback(() => setToasts((t) => t.slice(1)), []);
  return { incoming, toast: toasts[0] ?? null, dismiss };
}
