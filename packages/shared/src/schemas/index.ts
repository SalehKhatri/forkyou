/**
 * Every request and response shape of the API. Fields added later are optional or defaulted, so
 * clients still read answers from servers that predate them: read a missing one as its default.
 * No answer outside the staff routes reveals whether a username exists or is hidden by staff.
 */
export * from "./auth.js";
export { type ApiError, apiErrorSchema } from "./common.js";
export * from "./friends.js";
export * from "./ingest.js";
export * from "./me.js";
export * from "./staff.js";
export * from "./stats.js";
export * from "./welcome.js";
