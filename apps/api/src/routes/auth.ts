import { SIGN_IN_HOME, signInPromptSchema, signInReturnSchema } from "@forkyou/shared";
import { Hono } from "hono";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import type { AppEnv } from "../context.js";
import { generateToken } from "../lib/crypto.js";
import { AppError } from "../lib/errors.js";
import { sessionCookieName, sessionCookieOptions } from "../middleware/auth.js";
import { createAuthSession, deleteAuthSession, upsertGithubUser } from "../services/auth.js";

const STATE_COOKIE = "fy_oauth_state";
/** Where to send you after signing in, if you started from a page sign-in may return to. */
const NEXT_COOKIE = "fy_oauth_next";

/** GitHub login. Mounted at /auth; reached by the browser via the web app's /api proxy. */
export const authRoutes = new Hono<AppEnv>()
  .get("/github", (c) => {
    const { github, env } = c.var.deps;
    if (!github) throw new AppError(503, "oauth_unconfigured", "GitHub login is not configured");
    const state = generateToken();
    const cookie = {
      httpOnly: true,
      secure: env.NODE_ENV === "production",
      sameSite: "Lax" as const,
      path: "/",
      maxAge: 600,
    };
    setCookie(c, STATE_COOKIE, state, cookie);
    // Only the exact shapes signInReturnSchema allows; anything else is ignored, never followed.
    const next = signInReturnSchema.safeParse(c.req.query("next"));
    if (next.success) setCookie(c, NEXT_COOKIE, next.data, cookie);
    else deleteCookie(c, NEXT_COOKIE, { path: "/" });
    const pickAccount = signInPromptSchema.safeParse(c.req.query("prompt")).success;
    return c.redirect(github.authorizationUrl(state, { pickAccount }).toString());
  })

  .get("/github/callback", async (c) => {
    const { github, db, env, now } = c.var.deps;
    if (!github) throw new AppError(503, "oauth_unconfigured", "GitHub login is not configured");

    const state = c.req.query("state");
    const code = c.req.query("code");
    const expected = getCookie(c, STATE_COOKIE);
    const next = signInReturnSchema.safeParse(getCookie(c, NEXT_COOKIE));
    deleteCookie(c, STATE_COOKIE, { path: "/" });
    deleteCookie(c, NEXT_COOKIE, { path: "/" });
    if (!state || !code || !expected || state !== expected) {
      return c.redirect(`${env.WEB_URL}/login?error=state`);
    }

    let profile: Awaited<ReturnType<typeof github.exchangeCode>>;
    try {
      profile = await github.exchangeCode(code);
    } catch (err) {
      c.var.deps.log.error("github oauth exchange failed", err, { requestId: c.get("requestId") });
      return c.redirect(`${env.WEB_URL}/login?error=github`);
    }

    const user = await upsertGithubUser(db, profile);
    const session = await createAuthSession(db, user.id, now());
    setCookie(
      c,
      sessionCookieName(env),
      session.token,
      sessionCookieOptions(env, session.expiresAt),
    );
    const back = next.success ? next.data : SIGN_IN_HOME;
    const to = user.welcomedAt ? back : `/welcome?next=${encodeURIComponent(back)}`;
    return c.redirect(`${env.WEB_URL}${to}`);
  })

  .post("/logout", async (c) => {
    const { db, env } = c.var.deps;
    const name = sessionCookieName(env);
    const token = getCookie(c, name);
    if (token) await deleteAuthSession(db, token);
    deleteCookie(c, name, { path: "/", secure: env.NODE_ENV === "production" });
    return c.body(null, 204);
  });
