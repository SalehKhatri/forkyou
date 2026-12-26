import type { PublicProfile, ReviewQueueEntry, StaffOverview, StaffRole } from "@forkyou/shared";
import type { Hono } from "hono";
import type { Db } from "./db/client.js";
import type { User } from "./db/schema.js";
import type { Env } from "./env.js";
import type { TtlCache } from "./lib/cache.js";
import type { EventHub } from "./lib/events.js";
import type { Logger } from "./lib/log.js";
import type { SignupTally } from "./lib/signup-tally.js";
import type { GithubOAuth } from "./services/github.js";
import type { RankStandings } from "./services/rank-badges.js";

/** Built in src/index.ts and passed to createApp; tests build their own. */
export type Deps = {
  db: Db;
  env: Env;
  github: GithubOAuth | null;
  leaderboardCache: TtlCache<unknown>;
  /**
   * Public profiles by lowercased username, null for "no page". Bounded, since anyone picks the
   * keys. Cleared with the leaderboard's, whenever what a profile shows can change at once.
   */
  profileCache: TtlCache<PublicProfile | null>;
  /** The staff overview, fresh for a minute: it aggregates the whole service. */
  overviewCache: TtlCache<StaffOverview>;
  /** The staff review queue, fresh for a minute: it reads every session of the last week. */
  reviewQueueCache: TtlCache<ReviewQueueEntry[]>;
  /**
   * The ranking of every finished week behind the rank badges. Refreshing it awards them. Read
   * with `getRankStandings`.
   */
  rankCache: TtlCache<RankStandings>;
  /** This server's open live-event streams, fed by Postgres `NOTIFY` (ADR 0030). */
  events: EventHub;
  /** How often an idle event stream gets a comment, so proxies don't close it. */
  eventKeepAliveMs: number;
  /**
   * How long one event stream stays open. The browser then reconnects, and its session is checked
   * again, so a signed-out tab doesn't keep getting events forever.
   */
  eventMaxLifetimeMs: number;
  /** "Where you heard" answers waiting to be written in a batch. */
  signupTally: SignupTally;
  log: Logger;
  now: () => Date;
};

export type AppEnv = {
  Variables: {
    deps: Deps;
    /** Set by `requireAuth`. */
    user: User;
    /** Set by `requireStaff`, on staff routes only. */
    staffRole: StaffRole;
  };
};

export type App = Hono<AppEnv>;
