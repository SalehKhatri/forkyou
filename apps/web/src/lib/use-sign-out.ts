"use client";

import { useRouter } from "next/navigation";
import { api } from "@/lib/api.client";

/** Ends the session, then goes home and re-renders, so nothing signed-in stays on screen. */
export function useSignOut(): () => Promise<void> {
  const router = useRouter();
  return async () => {
    await api("/auth/logout", { method: "POST" });
    router.push("/");
    router.refresh();
  };
}
