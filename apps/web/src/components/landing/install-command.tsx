"use client";

import { useState } from "react";
import { INSTALL_COMMAND } from "@/lib/install";
import { InToastArea, Toast } from "../ui";

/**
 * The install command on the LED footer, with a copy button that says when it worked, and a
 * toast to confirm it. The button is always as wide as "Copied", so the command never shifts.
 */
export function InstallCommand() {
  const [copied, setCopied] = useState(false);
  // Each copy gets a fresh toast, so copying again restarts its timer.
  const [copies, setCopies] = useState(0);
  return (
    <div className="flex min-h-11 flex-wrap items-center gap-3 rounded-xl border border-led-fg/20 bg-led-fg/5 py-1 pr-1 pl-4 font-mono text-sm">
      <span className="min-w-0 flex-1 break-words">
        {/*
          Each word stays whole, so the command only wraps at its spaces, never inside a flag. The
          prompt sticks to the first word.
        */}
        {INSTALL_COMMAND.split(" ").map((word, i) => (
          <span key={word} className="whitespace-nowrap">
            {i === 0 ? (
              <span aria-hidden className="text-led-fg/60">
                ${" "}
              </span>
            ) : (
              " "
            )}
            {word}
          </span>
        ))}
      </span>
      <button
        type="button"
        onClick={async () => {
          await navigator.clipboard.writeText(INSTALL_COMMAND);
          setCopied(true);
          setCopies((n) => n + 1);
        }}
        className="min-h-9 cursor-pointer rounded-lg px-3 font-sans text-sm font-semibold text-led-fg hover:bg-led-fg/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-led-accent"
      >
        <span className="grid">
          <span className="col-start-1 row-start-1">{copied ? "Copied" : "Copy"}</span>
          <span aria-hidden className="invisible col-start-1 row-start-1">
            Copied
          </span>
        </span>
      </button>
      {copied && (
        <InToastArea>
          <Toast key={copies} onDismiss={() => setCopied(false)} durationMs={3000}>
            Copied. Paste it into a terminal to install ForkYou.
          </Toast>
        </InToastArea>
      )}
    </div>
  );
}
