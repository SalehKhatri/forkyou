"use client";

import type { FriendNotifications } from "@forkyou/shared";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api.client";
import { acceptedLine, onFriendsChanged, watchFriendEvents } from "@/lib/friend-events";
import { holdPageReady } from "@/lib/page-ready";

/** One toast to show: what happened, and whose avatar goes with it. */
export type FriendToast = {
  key: string;
  text: string;
  username: string;
  avatarUrl: string | null;
};

/**
 * Live friend notifications for the signed-in header (ADR 0027): how many requests wait for you,
 * and the toasts to show, one at a time. A request shows as soon as it's sent; acceptances come
 * from the catch-up (`GET /v1/friends/notifications`), which runs whenever the stream is ready,
 * after each event and after you change your friends on this page. Catch-ups run one at a time,
 * each after the last has marked its acceptances seen, so each acceptance shows once. Every event
 * also refreshes the page's server data, so a friends list or board on screen follows it.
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
