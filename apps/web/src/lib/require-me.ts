import type { MeResponse } from "@forkyou/shared";
import { redirect } from "next/navigation";
import { getMe } from "./api.server";
import { welcomePath } from "./welcome";

/**
 * You, on a page that needs an account: signed out goes to sign in, and until the welcome step is
 * done it goes there first (ADR 0032). `path` is where both come back to.
 */
export async function requireMe(path: string): Promise<MeResponse> {
  const me = await getMe();
  if (!me) redirect(`/login?next=${path}`);
  if (me.welcomed === false) redirect(welcomePath(path));
  return me;
}
