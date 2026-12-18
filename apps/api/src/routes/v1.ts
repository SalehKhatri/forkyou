import {
  accountDeleteSchema,
  apiKeyCreateSchema,
  badgesSeenSchema,
  friendBlockSchema,
  friendLinkResolveSchema,
  friendNotificationsSeenSchema,
  friendRequestSchema,
  type IngestResult,
  isBadgeId,
  isRowStyle,
  isTitle,
  LEADERBOARD_RANGES,
  type LeaderboardRange,
  type LeaderboardResponse,
  leaderboardQuerySchema,
  MAX_EVENT_STREAMS_PER_USER,
  type MeResponse,
  presenceInputSchema,
  rowUpdateSchema,
  type Session,
  sessionBatchSchema,
  settingsUpdateSchema,
  statsQuerySchema,
  todayQuerySchema,
} from "@forkyou/shared";
import { eq } from "drizzle-orm";
import { type Context, Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { deleteCookie } from "hono/cookie";
import { streamSSE } from "hono/streaming";
import { z } from "zod";
import type { AppEnv } from "../context.js";
import { users } from "../db/schema.js";
import type { Env } from "../env.js";
import { AppError, errorBody, notFound } from "../lib/errors.js";
import { staffRoleOf } from "../lib/staff.js";
import { isValidTimeZone } from "../lib/time.js";
import { validate } from "../lib/validate.js";
import { requireAuth, sessionCookieName, sessionUser } from "../middleware/auth.js";
import { deleteAccount, exportAccount, saveTimeZone } from "../services/account.js";
import { createApiKey, listApiKeys, revokeApiKey } from "../services/auth.js";
import { awardBadgesForUpload, getMyBadges, markBadgesSeen } from "../services/badges.js";
import {
  acceptFriendRequest,
  blockUser,
  createFriendLink,
  deleteFriendLink,
  deleteFriendRequest,
  friendIds,
  friendNotifications,
  friendStatus,
  listFriends,
  markAcceptancesSeen,
  removeFriend,
  resolveFriendLink,
  sendFriendRequest,
  unblockUser,
} from "../services/friends.js";
import { ingestSessions } from "../services/ingest.js";
import { getFriendsBoard, getLeaderboard } from "../services/leaderboard.js";
import { listOnlineUsers, recordPresence } from "../services/presence.js";
import { getPrivateProfile, getProfileForFriend, getPublicProfile } from "../services/profile.js";
import { getRankStandings } from "../services/rank-badges.js";
import { saveRow } from "../services/row.js";
import { getTodaySeconds, getUserStats } from "../services/stats.js";

/** A board from the shared cache, as everyone sees it: the profile's ranks come from here too. */
const cachedBoard = (c: Context<AppEnv>, range: LeaderboardRange): Promise<LeaderboardResponse> => {
  const { db, leaderboardCache, now } = c.var.deps;
  return leaderboardCache.getOrSet(range, () =>
    getLeaderboard(db, range, now()),
  ) as Promise<LeaderboardResponse>;
};

/** All three boards from the shared cache, by range: a profile's ranks come from these. */
async function allBoards(
  c: Context<AppEnv>,
): Promise<Record<LeaderboardRange, LeaderboardResponse>> {
  const boards = await Promise.all(LEADERBOARD_RANGES.map((range) => cachedBoard(c, range)));
  return Object.fromEntries(LEADERBOARD_RANGES.map((range, i) => [range, boards[i]])) as Record<
    LeaderboardRange,
    LeaderboardResponse
  >;
}

/** Your row as you chose it; ids the catalogues no longer know read as the defaults. */
const meRow = (u: AppEnv["Variables"]["user"]): MeResponse["row"] => ({
  style: isRowStyle(u.rowStyle) ? u.rowStyle : "plain",
  title: u.title !== null && isTitle(u.title) ? u.title : null,
  pinnedBadges: u.pinnedBadges.filter(isBadgeId),
});

const toMe = (u: AppEnv["Variables"]["user"], env: Env): MeResponse => ({
  id: u.id,
  username: u.username,
  name: u.name,
  avatarUrl: u.avatarUrl,
  showPresence: u.showPresence,
  showLanguage: u.showLanguage,
  leaderboardHidden: u.leaderboardHiddenAt !== null,
  leaderboardHiddenReason:
    u.leaderboardHiddenAt !== null && u.leaderboardHiddenReasonVisible
      ? u.leaderboardHiddenReason
      : null,
  staffRole: staffRoleOf(u, env),
  showMomentBadges: u.showMomentBadges,
  profilePublic: u.profilePublic,
  presenceLanguage: u.presenceLanguage,
  row: meRow(u),
  createdAt: u.createdAt.toISOString(),
});

/**
 * Awards the badges an upload earned, once its sessions are stored (ADR 0014). Never fails the
 * upload: a missed check is caught by the next upload or by `db:award-badges`. Returns how many
 * tiers were earned, for the log.
 */
async function awardAfterUpload(
  c: Context<AppEnv>,
  sessions: Session[],
  result: IngestResult,
  at: Date,
): Promise<number> {
  if (result.accepted === 0) return 0;
  const rejected = new Set(result.rejected.map((r) => r.id));
  const stored = sessions
    .filter((s) => !rejected.has(s.id))
    .map((s) => ({ startedAt: new Date(s.startedAt), durationSeconds: s.durationSeconds }));
  try {
    return (await awardBadgesForUpload(c.var.deps.db, c.var.user.id, stored, at)).length;
  } catch (error) {
    c.var.deps.log.error("badge award failed", error, { requestId: c.get("requestId") });
    return 0;
  }
}

export const v1Routes = new Hono<AppEnv>()
  // ------------------------------------------------------------ editor extensions
  .post(
    "/sessions",
    bodyLimit({
      maxSize: 512 * 1024,
      onError: (c) => c.json(errorBody("payload_too_large", "Request body exceeds 512 KB"), 413),
    }),
    requireAuth("apiKey"),
    validate("json", sessionBatchSchema),
    async (c) => {
      const { db, now } = c.var.deps;
      const { sessions } = c.req.valid("json");
      const at = now();
      const result = await ingestSessions(db, c.var.user.id, sessions, at);
      const badges = await awardAfterUpload(c, sessions, result, at);
      // Counts only: a spike in one rejection reason points at a client bug or a cheating attempt.
      const rejected: Record<string, number> = {};
      for (const { reason } of result.rejected) rejected[reason] = (rejected[reason] ?? 0) + 1;
      c.var.deps.log.info("ingest", {
        accepted: result.accepted,
        duplicates: result.duplicates,
        rejected,
        badges,
        requestId: c.get("requestId"),
      });
      return c.json(result);
    },
  )
  .post("/presence", requireAuth("apiKey"), validate("json", presenceInputSchema), async (c) => {
    const { db, now } = c.var.deps;
    await recordPresence(db, c.var.user.id, c.req.valid("json"), now());
    return c.body(null, 204);
  })

  // ------------------------------------------------------------ signed-in user
  .get("/me", requireAuth("apiKey", "session"), (c) => c.json(toMe(c.var.user, c.var.deps.env)))
  // Web only: an API key (an editor, a script) can't delete the account or download its data.
  .delete("/me", requireAuth("session"), validate("json", accountDeleteSchema), async (c) => {
    const { db, env, leaderboardCache } = c.var.deps;
    if (c.req.valid("json").confirm !== c.var.user.username) {
      throw new AppError(400, "confirmation_mismatch", "Type your username to confirm");
    }
    await deleteAccount(db, c.var.user.id);
    leaderboardCache.clear();
    c.var.deps.profileCache.clear();
    deleteCookie(c, sessionCookieName(env), { path: "/", secure: env.NODE_ENV === "production" });
    return c.body(null, 204);
  })
  .get("/me/export", requireAuth("session"), async (c) => {
    const { db, now } = c.var.deps;
    const at = now();
    const data = await exportAccount(db, c.var.user, toMe(c.var.user, c.var.deps.env), at);
    const filename = `forkyou-${c.var.user.username}-${at.toISOString().slice(0, 10)}.json`;
    c.header("Content-Disposition", `attachment; filename="${filename}"`);
    c.header("Cache-Control", "no-store");
    return c.json(data);
  })
  .patch(
    "/me/settings",
    requireAuth("session"),
    validate("json", settingsUpdateSchema),
    async (c) => {
      const patch = c.req.valid("json");
      const [updated] = await c.var.deps.db
        .update(users)
        .set(patch)
        .where(eq(users.id, c.var.user.id))
        .returning();
      if (!updated) throw notFound("User");
      c.var.deps.leaderboardCache.clear();
      c.var.deps.profileCache.clear();
      return c.json(toMe(updated, c.var.deps.env));
    },
  )
  // ------------------------------------------------------------ friends (ADR 0017)
  // Web only: editors have no business with friends, so API keys can't read or change them.
  .get("/friends", requireAuth("session"), async (c) =>
    c.json(await listFriends(c.var.deps.db, c.var.user)),
  )
  .get("/friends/status/:username", requireAuth("session"), async (c) =>
    c.json(await friendStatus(c.var.deps.db, c.var.user, c.req.param("username"))),
  )
  // Per user, so never cached: it's computed from daily_stats for you and your friends only.
  .get(
    "/leaderboard/friends",
    requireAuth("session"),
    validate("query", leaderboardQuerySchema),
    async (c) => {
      const { db, now } = c.var.deps;
      const friends = await friendIds(db, c.var.user.id);
      const board = await getFriendsBoard(
        db,
        c.var.user.id,
        friends,
        c.req.valid("query").range,
        now(),
      );
      c.header("Cache-Control", "private, no-store");
      return c.json(board);
    },
  )
  // What a returning tab missed while its event stream was closed (ADR 0017).
  .get("/friends/notifications", requireAuth("session"), async (c) => {
    c.header("Cache-Control", "private, no-store");
    return c.json(await friendNotifications(c.var.deps.db, c.var.user));
  })
  .post(
    "/friends/notifications/seen",
    requireAuth("session"),
    validate("json", friendNotificationsSeenSchema),
    async (c) => {
      const { db, now } = c.var.deps;
      await markAcceptancesSeen(db, c.var.user, c.req.valid("json").usernames, now());
      return c.body(null, 204);
    },
  )
  /*
   * Live friend events (ADR 0017), as Server-Sent Events: `ready` once it's open, then
   * `friend_request` and `friend_accepted` as they happen, and a comment every
   * `eventKeepAliveMs` so proxies don't close an idle stream. The session is checked once, when it
   * opens. An open stream costs memory, not queries: events come from Postgres `NOTIFY`.
   */
  .get("/me/events", requireAuth("session"), (c) => {
    const { events, eventKeepAliveMs, eventMaxLifetimeMs } = c.var.deps;
    const me = c.var.user;
    if (events.count(me.id) >= MAX_EVENT_STREAMS_PER_USER) {
      throw new AppError(
        429,
        "too_many_streams",
        `At most ${MAX_EVENT_STREAMS_PER_USER} live streams at once. Close another tab.`,
      );
    }
    const res = streamSSE(c, async (stream) => {
      // Resolves when the client goes, or the server ends the stream (shutdown, lifetime), so the
      // wait between keep-alives never holds a closed stream open.
      const ended = new Promise<void>((resolve) => stream.onAbort(resolve));
      const stop = events.subscribe(
        me.id,
        (event) => {
          void stream.writeSSE({
            event: event.type,
            data: JSON.stringify({ username: event.username, avatarUrl: event.avatarUrl }),
          });
        },
        () => stream.abort(),
      );
      const deadline = performance.now() + eventMaxLifetimeMs;
      await stream.writeSSE({ event: "ready", data: "{}" });
      while (!stream.aborted && performance.now() < deadline) {
        const wait = Math.min(eventKeepAliveMs, Math.max(0, deadline - performance.now()));
        await Promise.race([stream.sleep(wait), ended]);
        if (!stream.aborted && performance.now() < deadline) {
          await stream.write(": keep-alive\n\n");
        }
      }
      stop();
    });
    // streamSSE sets `no-cache`; this is one person's stream, so never store it anywhere, and ask
    // proxies that buffer (nginx) to pass each event straight on. no-transform stops a proxy from
    // compressing it: the web app's /api rewrite gzips otherwise, holding every event until the
    // stream ends.
    res.headers.set("Cache-Control", "private, no-store, no-transform");
    res.headers.set("X-Accel-Buffering", "no");
    return res;
  })
  .post(
    "/friends/requests",
    requireAuth("session"),
    validate("json", friendRequestSchema),
    async (c) => {
      const { db, now } = c.var.deps;
      const result = await sendFriendRequest(db, c.var.user, c.req.valid("json"), now());
      return c.json(result, result.status === "pending" ? 201 : 200);
    },
  )
  .post("/friends/requests/:username/accept", requireAuth("session"), async (c) => {
    const { db, now } = c.var.deps;
    await acceptFriendRequest(db, c.var.user, c.req.param("username"), now());
    return c.body(null, 204);
  })
  .delete("/friends/requests/:username", requireAuth("session"), async (c) => {
    await deleteFriendRequest(c.var.deps.db, c.var.user, c.req.param("username"));
    return c.body(null, 204);
  })
  // Your friend link, under /me so it can't collide with /friends/:username for someone named
  // "link". The friend endpoints take the token in request bodies, never in a URL. The one URL
  // that carries it is `/auth/github?next=/f/<token>`, when someone signs in from the link.
  .post("/me/friend-link", requireAuth("session"), async (c) => {
    const { db, now } = c.var.deps;
    return c.json(await createFriendLink(db, c.var.user, now()), 201);
  })
  .delete("/me/friend-link", requireAuth("session"), async (c) => {
    await deleteFriendLink(c.var.deps.db, c.var.user);
    return c.body(null, 204);
  })
  .post(
    "/friends/links/resolve",
    requireAuth("session"),
    validate("json", friendLinkResolveSchema),
    async (c) =>
      c.json(await resolveFriendLink(c.var.deps.db, c.var.user, c.req.valid("json").token)),
  )
  .post(
    "/friends/blocks",
    requireAuth("session"),
    validate("json", friendBlockSchema),
    async (c) => {
      const { db, now } = c.var.deps;
      return c.json(await blockUser(db, c.var.user, c.req.valid("json").username, now()));
    },
  )
  .delete("/friends/blocks/:username", requireAuth("session"), async (c) => {
    await unblockUser(c.var.deps.db, c.var.user, c.req.param("username"));
    return c.body(null, 204);
  })
  .delete("/friends/:username", requireAuth("session"), async (c) => {
    await removeFriend(c.var.deps.db, c.var.user, c.req.param("username"));
    return c.body(null, 204);
  })

  .patch("/me/row", requireAuth("session"), validate("json", rowUpdateSchema), async (c) => {
    const updated = await saveRow(c.var.deps.db, c.var.user, c.req.valid("json"));
    c.var.deps.leaderboardCache.clear();
    c.var.deps.profileCache.clear();
    return c.json(toMe(updated, c.var.deps.env));
  })
  .get(
    "/me/today",
    requireAuth("apiKey", "session"),
    validate("query", todayQuerySchema),
    async (c) => {
      const { tz } = c.req.valid("query");
      if (!isValidTimeZone(tz))
        throw new AppError(400, "invalid_request", `Unknown time zone: ${tz}`);
      const { db, now } = c.var.deps;
      return c.json(await getTodaySeconds(db, c.var.user.id, tz, now()));
    },
  )
  .get(
    "/me/stats",
    requireAuth("apiKey", "session"),
    validate("query", statsQuerySchema),
    async (c) => {
      const query = c.req.valid("query");
      if (!isValidTimeZone(query.tz))
        throw new AppError(400, "invalid_request", `Unknown time zone: ${query.tz}`);
      const { db, now } = c.var.deps;
      // Only a zone the client sent, never the "UTC" default, becomes your badges' local time.
      if (c.req.query("tz") !== undefined) await saveTimeZone(db, c.var.user, query.tz);
      return c.json(await getUserStats(db, c.var.user.id, query, now()));
    },
  )

  .get("/me/badges", requireAuth("apiKey", "session"), async (c) => {
    const { db, rankCache, log, now } = c.var.deps;
    const at = now();
    const standings = await getRankStandings(rankCache, db, log, at);
    return c.json(await getMyBadges(db, c.var.user.id, standings, at));
  })
  .post(
    "/me/badges/seen",
    requireAuth("session"),
    validate("json", badgesSeenSchema),
    async (c) => {
      const { db, now } = c.var.deps;
      await markBadgesSeen(db, c.var.user.id, c.req.valid("json").tiers, now());
      return c.body(null, 204);
    },
  )

  // ------------------------------------------------------------ API keys (web only)
  .get("/keys", requireAuth("session"), async (c) =>
    c.json(await listApiKeys(c.var.deps.db, c.var.user.id)),
  )
  .post("/keys", requireAuth("session"), validate("json", apiKeyCreateSchema), async (c) => {
    const created = await createApiKey(c.var.deps.db, c.var.user.id, c.req.valid("json").name);
    return c.json(created, 201);
  })
  .delete(
    "/keys/:id",
    requireAuth("session"),
    validate("param", z.object({ id: z.uuid() })),
    async (c) => {
      const ok = await revokeApiKey(c.var.deps.db, c.var.user.id, c.req.valid("param").id);
      if (!ok) throw notFound("API key");
      return c.body(null, 204);
    },
  )

  // ------------------------------------------------------------ public
  .get("/leaderboard", validate("query", leaderboardQuerySchema), async (c) => {
    const { range } = c.req.valid("query");
    c.header("Cache-Control", "public, max-age=30");
    return c.json(await cachedBoard(c, range));
  })
  // GitHub usernames are at most 39 characters.
  .get(
    "/users/:username",
    validate("param", z.object({ username: z.string().min(1).max(39) })),
    async (c) => {
      const { username } = c.req.valid("param");
      const { db, profileCache, now } = c.var.deps;
      const profile = await profileCache.getOrSet(username.toLowerCase(), async () =>
        getPublicProfile(db, username, await allBoards(c), now()),
      );
      // The page carries noindex (ADR 0012); so does the data behind it, reachable via /api.
      c.header("X-Robots-Tag", "noindex");
      if (!profile) {
        // A friend sees a switched-off profile anyway (ADR 0017). It's their view alone, so it's
        // built outside the shared cache and never cached anywhere.
        const viewer = await sessionUser(c);
        const forFriend = viewer
          ? await getProfileForFriend(db, viewer, username, () => allBoards(c), now())
          : null;
        // Unknown, switched off and hidden by staff all answer alike (ADR 0012).
        if (!forFriend) throw notFound("User");
        c.header("Cache-Control", "private, no-store");
        return c.json(forFriend);
      }
      c.header("Cache-Control", "public, max-age=30");
      return c.json(profile);
    },
  )
  .get(
    "/users/:username/private",
    validate("param", z.object({ username: z.string().min(1).max(39) })),
    async (c) => {
      const { db } = c.var.deps;
      const page = await getPrivateProfile(db, c.req.valid("param").username);
      c.header("X-Robots-Tag", "noindex");
      // Unknown, public and hidden by staff all answer alike; only a switched-off profile has one.
      if (!page) throw notFound("User");
      // The same for everyone, and only a username and avatar: cached like a public profile, but
      // not in the server's own cache, so switching the profile off shows it at once.
      c.header("Cache-Control", "public, max-age=30");
      return c.json(page);
    },
  )
  .get("/presence/online", async (c) => {
    const { db, now } = c.var.deps;
    c.header("Cache-Control", "public, max-age=15");
    return c.json(await listOnlineUsers(db, { now: now() }));
  });
