import { cx } from "@/lib/cx";
import { LedPanel } from "../ui";
import { BoardRow, type BoardRowEntry } from "./board-row";

/**
 * Your row as everyone sees it, for previews. A copy, so no `#me` anchor, no link to your profile
 * and no Ember peeking.
 */
export function RowPreview({ entry, className }: { entry: BoardRowEntry; className?: string }) {
  return (
    // Longhands: cx doesn't merge classes, so a `p-*` here would lose to LedPanel's own p-5.
    <LedPanel className={cx("rounded-[18px] px-2 py-2 sm:px-3.5 sm:py-3.5", className)}>
      <BoardRow entry={entry} you peek={false} anchor={false} link={false} />
    </LedPanel>
  );
}
