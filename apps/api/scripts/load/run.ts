/**
 * Simulates editor extensions (and some web traffic) against an API seeded by seed.sql.
 * See apps/api/scripts/load/README.md.
 *
 *   BASE_URL=http://localhost:4100 CLIENTS=800 DURATION_S=600 \
 *     pnpm --filter @forkyou/api exec tsx scripts/load/run.ts
 *
 * Each client follows the VS Code extension's schedule: presence every 60 s, an upload of 1-2
 * sessions every 3-5 minutes, and a /v1/me/today request after each upload (the status bar).
 * The web side requests the leaderboard and the online list at fixed rates, and, signed in as a
 * random user, friends boards and profiles (ADR 0028): half of the profiles are a friend's, which
 * for a switched-off profile is the uncached friend's view. Prints latency per endpoint every 30 s
 * and a summary at the end; with REPORT_JSON, also writes the summary there as JSON (perf-bench
 * reads it).
 */
import { randomInt, randomUUID } from "node:crypto";
import { writeFileSync } from "node:fs";

const BASE_URL = process.env.BASE_URL ?? "http://localhost:4100";
const CLIENTS = Number(process.env.CLIENTS ?? 800);
const DURATION_MS = Number(process.env.DURATION_S ?? 600) * 1000;
/**
 * Runs this long before DURATION_S starts, with latencies not recorded, so the summary leaves out
 * the start (empty caches, streams still opening). Status codes are counted throughout.
 */
const WARMUP_MS = Number(process.env.WARMUP_S ?? 0) * 1000;
const REPORT_JSON = process.env.REPORT_JSON;
/** Multiplies every client's request rate, to simulate more users than CLIENTS. */
const SPEED = Number(process.env.SPEED ?? 1);
const LEADERBOARD_RPS = Number(process.env.LEADERBOARD_RPS ?? 2);
const ONLINE_RPS = Number(process.env.ONLINE_RPS ?? 1);
const FRIENDS_RPS = Number(process.env.FRIENDS_RPS ?? 2);
const PROFILE_RPS = Number(process.env.PROFILE_RPS ?? 2);
/** Live-event streams held open all run, like visible tabs, one user each. */
const EVENT_STREAMS = Number(process.env.EVENT_STREAMS ?? 500);
/** Friend requests sent per second between random users, so the streams get real events. */
const REQUEST_RPS = Number(process.env.REQUEST_RPS ?? 0.5);
/** seed.sql's users: friends boards and profiles pick from all of them, not just CLIENTS. */
const USERS = 2000;

const LANGUAGES = ["typescript", "python", "rust", "go", "java"];
const latencies = new Map<string, number[]>();
const statuses = new Map<string, number>();
/** The same counts by endpoint, then status (error messages can contain spaces). */
const statusesByEndpoint = new Map<string, Record<string, number>>();
let stopping = false;
let warmingUp = WARMUP_MS > 0;

/** `always` records the latency during the warm-up too: a stream's time to `ready` happens once. */
function record(endpoint: string, ms: number, status: string, always = false) {
  if (!warmingUp || always) {
    const list = latencies.get(endpoint) ?? [];
    list.push(ms);
    latencies.set(endpoint, list);
  }
  const key = `${endpoint} ${status}`;
  statuses.set(key, (statuses.get(key) ?? 0) + 1);
  const counts = statusesByEndpoint.get(endpoint) ?? {};
  counts[status] = (counts[status] ?? 0) + 1;
  statusesByEndpoint.set(endpoint, counts);
}

async function call(endpoint: string, path: string, init: RequestInit = {}) {
  const started = performance.now();
  try {
    const res = await fetch(`${BASE_URL}${path}`, init);
    await res.arrayBuffer();
    record(endpoint, performance.now() - started, String(res.status));
  } catch (error) {
    record(endpoint, performance.now() - started, `error:${(error as Error).message}`);
  }
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const between = (min: number, max: number) => min + Math.random() * (max - min);

async function client(n: number) {
  const headers = {
    authorization: `Bearer fy_load_${n}`,
    "content-type": "application/json",
  };
  const language = LANGUAGES[n % LANGUAGES.length];
  let lastEnd = Date.now() - 600_000;

  const presence = async () => {
    await sleep(between(0, 60_000) / SPEED);
    while (!stopping) {
      await call("POST /v1/presence", "/v1/presence", {
        method: "POST",
        headers,
        body: JSON.stringify({ online: true, language, editor: "vscode" }),
      });
      await sleep(60_000 / SPEED);
    }
  };

  const uploads = async () => {
    await sleep(between(0, 240_000) / SPEED);
    while (!stopping) {
      // One or two back-to-back sessions ending now, never overlapping earlier ones.
      const now = Date.now();
      const sessions = [];
      let start = Math.max(lastEnd + 1000, now - 480_000);
      const count = Math.random() < 0.5 ? 1 : 2;
      for (let i = 0; i < count; i++) {
        const end = i === count - 1 ? now : start + (now - start) / 2;
        const durationSeconds = Math.floor((end - start) / 1000);
        if (durationSeconds >= 1) {
          sessions.push({
            id: randomUUID(),
            startedAt: new Date(start).toISOString(),
            durationSeconds: Math.min(durationSeconds, 900),
            language,
            project: "load",
            editor: "vscode",
          });
        }
        start = end + 1000;
      }
      lastEnd = now;
      if (sessions.length > 0) {
        await call("POST /v1/sessions", "/v1/sessions", {
          method: "POST",
          headers,
          body: JSON.stringify({ sessions }),
        });
        await call("GET /v1/me/today", "/v1/me/today?tz=UTC", { headers });
      }
      await sleep(between(180_000, 300_000) / SPEED);
    }
  };

  await Promise.all([presence(), uploads()]);
}

async function fixedRate(
  endpoint: string,
  rps: number,
  request: () => string | [string, RequestInit],
) {
  if (rps <= 0) return;
  while (!stopping) {
    const next = request();
    if (typeof next === "string") void call(endpoint, next);
    else void call(endpoint, ...next);
    await sleep(1000 / rps);
  }
}

const RANGES = ["day", "week", "month"];
const randomRange = () => RANGES[Math.floor(Math.random() * 3)];
// randomInt, not Math.random: the user picked here is the one whose session a request sends.
const randomUser = () => randomInt(1, USERS + 1);
/** Signed in as seed user `n`, by the session cookie seed.sql made (both cookie names, so it works
 * against a production build too). */
const signedIn = (n: number): RequestInit => ({
  headers: { cookie: `fy_session=fy_load_session_${n}; __Host-fy_session=fy_load_session_${n}` },
});

/**
 * Seed friends (seed.sql) are: N and N+1 … N+5; every hundredth user and the next 200; load1 and
 * everyone. A request between them is a 409 (already friends), so pairs come from outside that.
 */
const seedFriends = (x: number, y: number) =>
  x === 1 ||
  y === 1 ||
  Math.abs(x - y) <= 5 ||
  (x % 100 === 0 && y > x && y <= x + 200) ||
  (y % 100 === 0 && x > y && x <= y + 200);

/** Two different users who aren't friends in the seed, so a request between them is a 2xx. */
function strangers(): [number, number] {
  for (;;) {
    const from = randomUser();
    const to = randomUser();
    if (from !== to && !seedFriends(from, to)) return [from, to];
  }
}

const streamsDone = new AbortController();
let eventsReceived = 0;

/**
 * Holds a live-event stream open as seed user `n` for the whole run, as a visible tab does: records
 * how long it took to say `ready`, then keeps reading so every event and keep-alive is consumed,
 * and counts the friend events it gets.
 */
async function eventStream(n: number) {
  // Opened 20 ms apart: from the host, Docker Desktop refuses a few hundred of 2,000 connections
  // opened at once, while 2,000 opened inside the API's container all connect (#149).
  await sleep((n - 1) * 20);
  if (stopping) return;
  const endpoint = "GET /v1/me/events (ready)";
  const opened = performance.now();
  try {
    const res = await fetch(`${BASE_URL}/v1/me/events`, {
      ...signedIn(n),
      signal: streamsDone.signal,
    });
    if (!res.ok || !res.body) {
      record(endpoint, performance.now() - opened, String(res.status), true);
      return;
    }
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let text = "";
    let ready = false;
    while (!stopping) {
      const { value, done } = await reader.read();
      if (done) break;
      text += decoder.decode(value, { stream: true });
      if (!ready && text.includes("event: ready")) {
        ready = true;
        record(endpoint, performance.now() - opened, "200", true);
      }
      // Count only complete events (ended by a blank line); keep the unfinished rest for later, so
      // an event split across two reads is counted once.
      const end = text.lastIndexOf("\n\n");
      if (end === -1) continue;
      eventsReceived += text.slice(0, end).match(/event: friend_\w+/g)?.length ?? 0;
      text = text.slice(end + 2);
    }
  } catch (error) {
    if (!stopping)
      record(endpoint, performance.now() - opened, `error:${(error as Error).message}`, true);
  }
}

function percentile(sorted: number[], p: number) {
  if (sorted.length === 0) return 0;
  return sorted[Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length))] ?? 0;
}

function report(label: string, since: Map<string, number>) {
  const lines = [`--- ${label}`];
  let total = 0;
  for (const [endpoint, list] of [...latencies].sort()) {
    const fresh = list.slice(since.get(endpoint) ?? 0);
    since.set(endpoint, list.length);
    total += fresh.length;
    const sorted = [...fresh].sort((a, b) => a - b);
    lines.push(
      `${endpoint.padEnd(28)} n=${String(fresh.length).padStart(6)}  p50=${percentile(sorted, 50).toFixed(1)}ms  p95=${percentile(sorted, 95).toFixed(1)}ms  p99=${percentile(sorted, 99).toFixed(1)}ms  max=${(sorted.at(-1) ?? 0).toFixed(1)}ms`,
    );
  }
  lines.push(`requests: ${total}`);
  console.log(lines.join("\n"));
}

const started = Date.now();
console.log(
  `${CLIENTS} clients × speed ${SPEED} for ${DURATION_MS / 1000}s (after ${WARMUP_MS / 1000}s warm-up) against ${BASE_URL}`,
);
const window = new Map<string, number>();
const ticker = setInterval(
  () => report(`${Math.round((Date.now() - started) / 1000)}s (last 30s)`, window),
  30_000,
);
const work = [
  ...Array.from({ length: CLIENTS }, (_, i) => client(i + 1)),
  fixedRate("GET /v1/leaderboard", LEADERBOARD_RPS, () => `/v1/leaderboard?range=${randomRange()}`),
  fixedRate("GET /v1/presence/online", ONLINE_RPS, () => "/v1/presence/online"),
  fixedRate("GET /v1/leaderboard/friends", FRIENDS_RPS, () => [
    `/v1/leaderboard/friends?range=${randomRange()}`,
    signedIn(randomUser()),
  ]),
  fixedRate("GET /v1/users/:username", PROFILE_RPS, () => {
    const viewer = randomUser();
    // Half the time a friend's profile (seed.sql: N is friends with N+1 … N+5), signed in, which
    // for one profile in ten is the uncached friend's view; otherwise a stranger's, signed out.
    if (Math.random() < 0.5) {
      const friend = Math.min(USERS, viewer + 1 + Math.floor(Math.random() * 5));
      return [`/v1/users/load${friend}`, signedIn(viewer)];
    }
    return `/v1/users/load${randomUser()}`;
  }),
  // Streams for the first EVENT_STREAMS users, then requests between random users to wake them.
  ...Array.from({ length: Math.min(EVENT_STREAMS, USERS) }, (_, i) => eventStream(i + 1)),
  fixedRate("POST /v1/friends/requests", REQUEST_RPS, () => {
    const [from, to] = strangers();
    return [
      "/v1/friends/requests",
      {
        method: "POST",
        headers: {
          ...(signedIn(from).headers as Record<string, string>),
          "content-type": "application/json",
        },
        body: JSON.stringify({ username: `load${to}` }),
      },
    ];
  }),
];
if (warmingUp) {
  await sleep(WARMUP_MS);
  warmingUp = false;
}
await sleep(DURATION_MS);
stopping = true;
streamsDone.abort();
clearInterval(ticker);
report("whole run", new Map());
console.log(`--- friend events received by the streams: ${eventsReceived}`);
console.log("--- status codes");
for (const [key, count] of [...statuses].sort()) console.log(`${key.padEnd(40)} ${count}`);
if (REPORT_JSON) {
  const endpoints = Object.fromEntries(
    [...latencies].map(([endpoint, list]) => {
      const sorted = [...list].sort((a, b) => a - b);
      const at = (p: number) => percentile(sorted, p);
      return [endpoint, { n: sorted.length, p50: at(50), p95: at(95), p99: at(99) }];
    }),
  );
  writeFileSync(
    REPORT_JSON,
    JSON.stringify({
      clients: CLIENTS,
      speed: SPEED,
      warmupS: WARMUP_MS / 1000,
      durationS: DURATION_MS / 1000,
      endpoints,
      statuses: Object.fromEntries(statusesByEndpoint),
      friendEvents: eventsReceived,
    }),
  );
}
process.exit(0);
void work;
