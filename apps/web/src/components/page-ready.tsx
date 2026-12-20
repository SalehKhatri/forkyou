"use client";

import { useEffect } from "react";
import { markHydrated } from "@/lib/page-ready";

/**
 * Sets `data-ready` on <html> after hydration (`src/lib/page-ready.ts`). Rendered last in the root
 * layout, so the effects of everything above it, which may hold the marker, have already run.
 */
export function PageReady() {
  useEffect(() => markHydrated(), []);
  return null;
}
