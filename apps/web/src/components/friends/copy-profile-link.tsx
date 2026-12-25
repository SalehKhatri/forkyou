"use client";

import { useState } from "react";
import { Button } from "../ui";

/** Your profile's address, to paste anywhere: how you invite someone (ADR 0029, decision 10). */
export function CopyProfileLink({
  username,
  variant = "primary",
}: {
  username: string;
  variant?: "primary" | "secondary";
}) {
  const [copied, setCopied] = useState(false);
  async function copy() {
    await navigator.clipboard.writeText(
      `${window.location.origin}/u/${encodeURIComponent(username)}`,
    );
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }
  return (
    <Button variant={variant} onClick={() => void copy()}>
      <span aria-live="polite">{copied ? "Copied" : "Copy your profile link"}</span>
    </Button>
  );
}
