import { z } from "zod";
import { BADGE_IDS, type BadgeId } from "../badges.js";
import { ROW_STYLE_IDS, type RowStyle, TITLE_IDS, type TitleId } from "../row-styles.js";

export const badgeId = z.enum(BADGE_IDS as [BadgeId, ...BadgeId[]]);
export const rowStyle = z.enum(ROW_STYLE_IDS as [RowStyle, ...RowStyle[]]);
export const titleId = z.enum(TITLE_IDS as [TitleId, ...TitleId[]]);

/** Error envelope returned by every non-2xx API response. */
export const apiErrorSchema = z.object({
  error: z.object({ code: z.string(), message: z.string() }),
});
export type ApiError = z.infer<typeof apiErrorSchema>;
