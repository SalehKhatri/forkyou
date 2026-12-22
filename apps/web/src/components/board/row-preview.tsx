import { cx } from "@/lib/cx";
import { LedPanel } from "../ui";
import { BoardRow, type BoardRowEntry } from "./board-row";

/**
 * Your row as everyone sees it, for previews. A copy, so no `#me` anchor, no link to your profile
 * and no Ember peeking.
 */
export function RowPreview({ entry, className }: { entry: BoardRowEntry; className?: string }) {
  return (
    <LedPanel className={cx("rounded-[18px] p-2 sm:p-3.5", className)}>
      <BoardRow entry={entry} you peek={false} anchor={false} link={false} />
    </LedPanel>
  );
}
