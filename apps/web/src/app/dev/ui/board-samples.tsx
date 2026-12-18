import { Board } from "@/components/board/board";
import { SAMPLE_BOARD } from "@/lib/sample-board";

/** The board with made-up people and "you" at #12, in one theme. */
export function BoardSamples({ theme }: { theme: "light" | "dark" }) {
  return (
    <div
      data-theme={theme}
      className="flex min-w-0 flex-col gap-4 rounded-panel border border-border bg-bg p-6 text-fg"
    >
      <h2 className="font-mono text-xs text-muted uppercase">Board, {theme}</h2>
      <Board entries={SAMPLE_BOARD} you="you" label={`Sample board, ${theme}`} range="week" />
    </div>
  );
}
