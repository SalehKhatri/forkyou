import { cx } from "@/lib/cx";
import { LedPanel } from "../ui";
import { BoardRow, type BoardRowEntry } from "./board-row";

/**
 * Your row on its own strip of the board, as everyone sees it: on the profile's "Your row on the
 * board" and in Settings → Privacy's preview, so both look the same. It's a copy of your row, so
 * it doesn't take the board's `#me` anchor or link to your profile, and Ember doesn't peek.
 */
export function RowPreview({ entry, className }: { entry: BoardRowEntry; className?: string }) {
  return (
    <LedPanel className={cx("rounded-[18px] p-2 sm:p-3.5", className)}>
      <BoardRow entry={entry} you peek={false} anchor={false} link={false} />
    </LedPanel>
  );
}
