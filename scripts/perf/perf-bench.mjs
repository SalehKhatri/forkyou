#!/usr/bin/env node
/**
 * Measures a change's effect on API speed: builds `origin/main` and the working tree as images,
 * then times the busy queries and a load test in four runs, main, branch, branch, main, each on a
 * fresh copy of the same seeded database with Postgres restarted. It compares each build's average
 * of two runs, prints a verdict from noise-aware thresholds (THRESHOLDS) and the noise between
 * main's two runs. Postgres's caches start cold in each run; the host's file cache doesn't.
 * Never edits the repository.
 *
 *   pnpm perf:bench                  # quick: 2 min of load per run, about 17 min in all
 *   pnpm perf:bench --full           # before a release: 6 min at 1×, then 4 min at 5×, per run
 *   pnpm perf:bench --against-itself # main against main: the thresholds should see no change
 *   pnpm perf:bench --report <file> --pr <N>
 *
 * The stack is apps/api/scripts/load/README.md's: compose project `forkyou-load`, Postgres on 5434
 * and the API on 4100, API 1 CPU / 1 GB, Postgres 1 CPU / 2 GB, seeded by seed.sql and
 * heavy-user.sql. Queries are timed by apps/api/scripts/load/queries.ts, the load by run.ts.
 *
 * Exit codes: 0 a verdict; 1 failed (a non-2xx response, data or image not as expected, something
 * left over); 2 a changed busy service serves an endpoint neither run.ts nor queries.ts measures
 * (scripts/perf/perf-bench-coverage.json maps each busy service to its endpoints).
 */
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { repoRoot } from "../repo-root.mjs";

const ROOT = repoRoot();
const LOAD = "apps/api/scripts/load";
const PROJECT = "forkyou-load";
const VOLUME = "forkyou_loadtest_pgdata";
const TEMPLATE = "forkyou_perf_template";
const API = `${PROJECT}-api-1`;
const PG = `${PROJECT}-postgres-1`;
const IMAGES = ["forkyou-perf-api", "forkyou-perf-tools"];
const BASE_URL = "http://localhost:4100";

/**
 * A difference counts as a change only past all three: `noise` times the metric's own noise (the
 * gap between main's two runs), `rel` and `abs` (ms, or CPU points). "Needs work" is fixed: past
 * both of its floors, whatever the noise.
 */
export const THRESHOLDS = {
  change: { noise: 2, rel: 0.15, abs: 2 },
  needsWork: { rel: 0.5, abs: 5 },
};

/** Quick mode judges p50 only: 2 minutes gives too few uploads for a p99. */
export const MODES = {
  quick: [{ speed: 1, durationS: 120 }],
  full: [
    { speed: 1, durationS: 360 },
    { speed: 5, durationS: 240 },
  ],
};
const WARMUP_S = 30;

/** Nearest-rank percentile: the smallest value with at least p% of values at or below it. */
export function percentile(values, p) {
  if (values.length === 0) return Number.NaN;
  const sorted = [...values].sort((a, b) => a - b);
  const rank = Math.max(1, Math.ceil((p / 100) * sorted.length));
  return sorted[rank - 1];
}

export function summarize(values) {
  return {
    n: values.length,
    p50: percentile(values, 50),
    p95: percentile(values, 95),
    p99: percentile(values, 99),
  };
}

/** "faster", "same", "slower" or "needs-work" for one metric, given its noise. */
export function classify(main, branch, noise = 0) {
  const { change, needsWork } = THRESHOLDS;
  const diff = branch - main;
  const rel = main > 0 ? diff / main : diff > 0 ? Number.POSITIVE_INFINITY : 0;
  if (diff >= needsWork.abs && rel >= needsWork.rel) return "needs-work";
  const size = Math.abs(diff);
  if (size <= change.noise * noise || size < change.abs || Math.abs(rel) < change.rel)
    return "same";
  return diff > 0 ? "slower" : "faster";
}

/** The run order: main, branch, branch, main cancels any drift that grows with each run. */
export const ORDER = ["main", "branch", "branch", "main"];

const mean = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length;

/** One build's runs averaged, percentile by percentile; a query or endpoint any run lacks is
 * left out. A run: `{ queries: [{ name, at, ms }], load: [{ speed, report, cpu }] }`. */
export function combine(runs) {
  const queries = [];
  for (const q of runs[0]?.queries ?? []) {
    const all = runs.map((r) => r.queries.find((x) => x.name === q.name && x.at === q.at));
    if (all.some((x) => !x)) continue;
    const stats = all.map((x) => summarize(x.ms));
    queries.push({
      name: q.name,
      at: q.at,
      p50: mean(stats.map((x) => x.p50)),
      p95: mean(stats.map((x) => x.p95)),
    });
  }
  const load = (runs[0]?.load ?? []).map(({ speed, report }) => {
    const same = runs.map((r) => r.load.find((x) => x.speed === speed));
    const endpoints = {};
    for (const e of Object.keys(report.endpoints)) {
      const all = same.map((x) => x?.report.endpoints[e]);
      if (all.some((x) => !x)) continue;
      endpoints[e] = {
        n: all.reduce((a, x) => a + x.n, 0),
        p50: mean(all.map((x) => x.p50)),
        p95: mean(all.map((x) => x.p95)),
        p99: mean(all.map((x) => x.p99)),
      };
    }
    const cpu = (c) => ({ avg: mean(same.map((x) => x?.cpu[c].avg ?? 0)) });
    return { speed, report: { endpoints }, cpu: { api: cpu("api"), postgres: cpu("postgres") } };
  });
  return { queries, load };
}

/** Compares two `combine`d builds; `noise` (from `noiseGaps`) is 0 for a metric it lacks, and
 * queries main has no baseline for are left out. */
export function compare(main, branch, { full, noise = new Map() }) {
  const out = [];
  const mainQueries = new Map((main.queries ?? []).map((q) => [`${q.name} @${q.at}`, q]));
  for (const q of branch.queries ?? []) {
    const key = `${q.name} @${q.at}`;
    const m = mainQueries.get(key);
    if (!m) continue;
    const [a, b] = [m, q];
    out.push({
      kind: "query",
      name: key,
      main: a.p50,
      branch: b.p50,
      mainP95: a.p95,
      branchP95: b.p95,
    });
  }
  for (const run of branch.load ?? []) {
    const m = (main.load ?? []).find((r) => r.speed === run.speed);
    if (!m) continue;
    for (const [endpoint, stats] of Object.entries(run.report.endpoints)) {
      const ms = m.report.endpoints[endpoint];
      if (!ms) continue;
      const name = `${endpoint} ${run.speed}×`;
      out.push({ kind: "loadP50", name, main: ms.p50, branch: stats.p50 });
      if (full) out.push({ kind: "loadP99", name, main: ms.p99, branch: stats.p99 });
    }
    for (const container of ["api", "postgres"]) {
      const name = `${container} CPU average ${run.speed}×`;
      out.push({ kind: "cpu", name, main: m.cpu[container].avg, branch: run.cpu[container].avg });
    }
  }
  return out.map((c) => {
    const gap = noise.get(c.name) ?? 0;
    return { ...c, noise: gap, result: classify(c.main, c.branch, gap) };
  });
}

/** Each metric's noise: how far apart main's two runs were, from `compare` of the two. */
export function noiseGaps(comparisons) {
  return new Map(comparisons.map((c) => [c.name, Math.abs(c.branch - c.main)]));
}

/**
 * Answers run.ts asks for on purpose, up to a share of the endpoint's requests: signed out, a
 * switched-off profile is a 404 (ADR 0028), about 5 % of profile requests with seed.sql's data.
 */
export const EXPECTED = { "GET /v1/users/:username": { status: "404", maxShare: 0.1 } };

/** How long a run may take, in minutes, for the midnight check: measured, plus a margin. */
export const RUN_MINUTES = { quick: 30, full: 75 };

/**
 * True when a run starting `now` and lasting `runMinutes` would touch 23:50–00:15 UTC: its runs
 * would measure different days (the first upload of a day costs more).
 */
export function nearMidnight(now, runMinutes) {
  const minutes = now.getUTCHours() * 60 + now.getUTCMinutes();
  return minutes < 15 || minutes + runMinutes >= 23 * 60 + 50;
}

/** Every response that wasn't 2xx (or EXPECTED, within its share), as
 * "endpoint: status × count". */
export function non2xx(report) {
  const out = [];
  for (const [endpoint, counts] of Object.entries(report.statuses)) {
    const total = Object.values(counts).reduce((a, b) => a + b, 0);
    const expected = EXPECTED[endpoint];
    for (const [status, count] of Object.entries(counts)) {
      if (/^2\d\d$/.test(status)) continue;
      if (expected?.status === status && count <= expected.maxShare * total) continue;
      out.push(`${endpoint}: ${status} × ${count}`);
    }
  }
  return out;
}

/**
 * A step that took over twice as long, and 30 s longer, in one of a build's runs than in the
 * other: the machine slept or stalled, and the noise it adds would hide a real change.
 */
export function stalls(phases) {
  const steps = new Map();
  for (const { name, seconds } of phases) {
    const m = /^run \d+ \((main|branch)\): (.+)$/.exec(name);
    if (!m) continue;
    const key = `${m[1]}: ${m[2]}`;
    steps.set(key, [...(steps.get(key) ?? []), seconds]);
  }
  const out = [];
  for (const [step, [a, b]] of steps) {
    if (b === undefined) continue;
    const [fast, slow] = [Math.min(a, b), Math.max(a, b)];
    if (slow > 2 * fast && slow - fast > 30)
      out.push(`${step} took ${Math.round(slow)} s in one run, ${Math.round(fast)} s in the other`);
  }
  return out;
}

/** The flags perf-bench takes; anything else stops it, so a typo never runs the wrong mode. */
export function parseArgs(argv) {
  const out = { full: false, againstItself: false, report: undefined, pr: undefined };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--full") out.full = true;
    else if (arg === "--against-itself") out.againstItself = true;
    else if (arg === "--report" || arg === "--pr") {
      const value = argv[++i];
      if (value === undefined || value.startsWith("--")) throw new Error(`${arg} needs a value`);
      out[arg.slice(2)] = value;
    } else throw new Error(`unknown argument: ${arg}`);
  }
  return out;
}

/**
 * How far main's two runs moved apart, by kind: the largest change in percent and in ms (or CPU
 * points).
 */
export function noiseSummary(comparisons) {
  const out = {};
  for (const c of comparisons) {
    out[c.kind] ??= { metrics: 0, maxRel: 0, maxAbs: 0 };
    const k = out[c.kind];
    k.metrics += 1;
    k.maxAbs = Math.max(k.maxAbs, Math.abs(c.branch - c.main));
    if (c.main > 0) k.maxRel = Math.max(k.maxRel, Math.abs(c.branch / c.main - 1));
  }
  return out;
}

/** The first that applies: a failure, needs work, slower, faster, no change. */
export function verdict(comparisons, failures = []) {
  if (failures.length > 0) return { verdict: "Failed", because: failures };
  const by = (r) => comparisons.filter((c) => c.result === r).map((c) => c.name);
  if (by("needs-work").length) return { verdict: "Slower, needs work", because: by("needs-work") };
  if (by("slower").length) return { verdict: "Slower, acceptable", because: by("slower") };
  if (by("faster").length) return { verdict: "Faster", because: by("faster") };
  return { verdict: "No measurable change", because: [] };
}

/** The endpoints run.ts records and queries.ts times, from their sources. */
export function coveredEndpoints(runTs, queriesTs) {
  const covered = new Set();
  for (const m of runTs.matchAll(/(?:fixedRate|call)\(\s*"([A-Z]+ \/[^"]*)"/g)) covered.add(m[1]);
  for (const m of runTs.matchAll(/endpoint = "([A-Z]+ \/[^" ]*)[^"]*"/g)) covered.add(m[1]);
  for (const m of queriesTs.matchAll(/covers: "([^"]+)"/g)) covered.add(m[1]);
  return covered;
}

/** Endpoints of changed busy services that nothing measures: `[{ path, endpoint }]`. */
export function uncovered(changedPaths, coverageMap, covered) {
  return changedPaths.flatMap((path) =>
    (coverageMap[path] ?? [])
      .filter((e) => !covered.has(e))
      .map((endpoint) => ({ path, endpoint })),
  );
}

/** What's in `after` and wasn't in `before`, for each kind of thing the run may leave behind. */
export function leftovers(before, after) {
  return Object.entries(after).flatMap(([kind, items]) =>
    items.filter((i) => !(before[kind] ?? []).includes(i)).map((i) => `${kind}: ${i}`),
  );
}

/** docs/performance.md's style: one decimal under 20 ms, whole numbers above. */
export function ms(value) {
  if (!Number.isFinite(value)) return "—";
  return value < 20 ? value.toFixed(1) : String(Math.round(value));
}

const span = (a, b) => (ms(a) === ms(b) ? ms(a) : `${ms(Math.min(a, b))}–${ms(Math.max(a, b))}`);

/** Under-load rows of docs/performance.md, by run.ts's endpoint name. */
const LOAD_ROWS = {
  "GET /v1/leaderboard": "`GET /v1/leaderboard` (from the 30 s cache)",
  "GET /v1/leaderboard/friends": "`GET /v1/leaderboard/friends` (not cached)",
  "GET /v1/users/:username": "`GET /v1/users/:username`",
  "GET /v1/me/today": "`GET /v1/me/today`",
  "POST /v1/sessions": "`POST /v1/sessions` (badge awards included)",
  "POST /v1/presence": "`POST /v1/presence`",
  "GET /v1/presence/online": "`GET /v1/presence/online`",
  "POST /v1/friends/requests": "`POST /v1/friends/requests`",
};

/** docs/performance.md rows whose numbers changed (`changed`: comparison names), with the
 * branch's values; under-load rows need both speeds, so only `--full` gives them. */
export function docRows(branch, changed, pr) {
  const p50 = new Map((branch.queries ?? []).map((q) => [`${q.name} @${q.at}`, q.p50]));
  const at = (name, time) => p50.get(`${name} @${time}`);
  const touches = (names) => names.some((n) => changed.has(n));
  const rows = [];
  const row = (what, metric, value, names) => {
    if (touches(names) && !value.includes("—"))
      rows.push(`| ${what} | ${metric} | ${value} | ${pr} |`);
  };
  const boards = ["day", "week", "month"].map((r) => `leaderboard ${r}`);
  row(
    "Leaderboard refresh, day / week / month",
    "p50 at 12:00 UTC (the slowest hour)",
    boards.map((b) => ms(at(b, "12:00"))).join(" / "),
    boards.map((b) => `${b} @12:00`),
  );
  row(
    "Leaderboard refresh, day / week / month",
    "p50 at 00:30 and 18:00 UTC",
    boards.map((b) => span(at(b, "00:30"), at(b, "18:00"))).join(" / "),
    boards.flatMap((b) => [`${b} @00:30`, `${b} @18:00`]),
  );
  const groups = ["~10", "~207", "1999"].map((g) => `friends board ${g}`);
  const times = ["00:00", "00:30", "12:00", "18:00"];
  row(
    "Friends board by group size",
    "p50, ~10 / ~207 / 2,000 members",
    groups
      .map((g) => {
        const all = times.map((t) => at(g, t)).filter((v) => v !== undefined);
        return all.length ? span(Math.min(...all), Math.max(...all)) : "—";
      })
      .join(" / "),
    groups.flatMap((g) => times.map((t) => `${g} @${t}`)),
  );
  const ranges = ["7d", "30d", "365d"];
  row(
    "`GET /v1/me/stats`, heavy user, `jit=off`",
    "p50, 7d / 30d / 365d",
    `${ranges.map((r) => ms(at(`stats ${r}, heavy user`, "12:00"))).join(" / ")}; with \`streak=false\` ${ranges
      .map((r) => ms(at(`stats ${r} streak=false, heavy user`, "12:00")))
      .join(" / ")}`,
    ranges.flatMap((r) => [
      `stats ${r}, heavy user @12:00`,
      `stats ${r} streak=false, heavy user @12:00`,
    ]),
  );
  row("`GET /v1/me/badges`, heavy user", "p50", `about ${ms(at("badges, heavy user", "12:00"))}`, [
    "badges, heavy user @12:00",
  ]);
  const one = branch.load?.find((r) => r.speed === 1);
  const five = branch.load?.find((r) => r.speed === 5);
  if (one && five) {
    for (const [endpoint, what] of Object.entries(LOAD_ROWS)) {
      const [a, b] = [one.report.endpoints[endpoint], five.report.endpoints[endpoint]];
      if (!a || !b) continue;
      row(
        what,
        "under load, 1× · 5×",
        `${ms(a.p50)} / ${ms(a.p99)} · ${ms(b.p50)} / ${ms(b.p99)}`,
        [1, 5].map((s) => `${endpoint} ${s}×`),
      );
    }
  }
  return rows;
}

const pct = (c) =>
  c.main > 0
    ? `${c.branch >= c.main ? "+" : ""}${Math.round((c.branch / c.main - 1) * 100)}%`
    : "—";

/** The full report, as Markdown. */
export function renderReport(r) {
  const lines = [`# perf-bench: ${r.verdict.verdict}`, ""];
  if (r.uncovered.length) {
    lines.push(
      "**Not measured:** these changed services serve endpoints nothing here exercises:",
      "",
    );
    for (const u of r.uncovered) lines.push(`- ${u.endpoint} (${u.path})`);
    lines.push("");
  }
  if (r.verdict.because.length) {
    lines.push("Because of:", "", ...r.verdict.because.map((b) => `- ${b}`), "");
  }
  lines.push(
    "## Setup",
    "",
    `- Mode: ${r.mode}${r.againstItself ? ", main against itself" : ""}`,
    `- main: ${r.mainCommit}; branch: ${r.branchRef}`,
    `- Data: ${Object.entries(r.rows)
      .map(([k, v]) => `${k} ${v.toLocaleString("en")}`)
      .join(", ")}`,
    "- Limits: API 1 CPU / 1 GB, Postgres 1 CPU / 2 GB",
    `- Queries: ${r.queriesNote}`,
    `- Phases: ${r.phases.map((p) => `${p.name} ${Math.round(p.seconds)} s`).join(", ")}`,
    "",
  );
  const table = (title, kinds, head) => {
    const rows = r.comparisons.filter((c) => kinds.includes(c.kind));
    if (!rows.length) return;
    lines.push(`## ${title}`, "", head, head.replace(/[^|]+/g, " --- "));
    for (const c of rows) {
      const p95 = c.kind === "query" ? ` (${ms(c.mainP95)})` : "";
      const p95b = c.kind === "query" ? ` (${ms(c.branchP95)})` : "";
      lines.push(
        `| ${c.name} | ${ms(c.main)}${p95} | ${ms(c.branch)}${p95b} | ${pct(c)} | ${ms(c.noise)} | ${c.result} |`,
      );
    }
    lines.push("");
  };
  table(
    "Queries, p50 (p95) ms",
    ["query"],
    "| Query @ UTC | main | branch | change | noise | result |",
  );
  table(
    "Under load, p50 ms",
    ["loadP50"],
    "| Endpoint | main | branch | change | noise | result |",
  );
  table(
    "Under load, p99 ms",
    ["loadP99"],
    "| Endpoint | main | branch | change | noise | result |",
  );
  table("CPU, average %", ["cpu"], "| Container | main | branch | change | noise | result |");
  lines.push(
    "## Noise: main's two runs",
    "",
    "Each metric's noise is in the tables above. A change counts only past twice its noise.",
    "",
    "| Kind | metrics | largest change | largest difference |",
    "| --- | --- | --- | --- |",
  );
  for (const [kind, n] of Object.entries(noiseSummary(r.noise))) {
    lines.push(`| ${kind} | ${n.metrics} | ${Math.round(n.maxRel * 100)}% | ${ms(n.maxAbs)} |`);
  }
  lines.push("");
  lines.push(
    "## Status codes",
    "",
    ...(r.errors.length ? r.errors.map((e) => `- ${e}`) : ["All 2xx."]),
    "",
  );
  lines.push(
    "## For docs/performance.md",
    "",
    ...(r.docRows.length ? r.docRows : ["No rows to change."]),
    "",
    "## Cleanup",
    "",
    r.leftovers.length ? r.leftovers.map((l) => `- Left over: ${l}`).join("\n") : "Clean.",
    "",
  );
  return lines.join("\n");
}

// ---- Running it: everything below talks to git and Docker. ----

const children = new Set();
/** Set by Ctrl-C or SIGTERM: no new command starts, so cleanup is the last thing that runs. */
let interrupted = null;

/** Runs a command; resolves with stdout, rejects with stderr on a non-zero exit. */
function run(cmd, args, { input, env, quiet = true, cwd = ROOT, cleaningUp = false } = {}) {
  if (interrupted && !cleaningUp) return Promise.reject(new Error(`stopped by ${interrupted}`));
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, {
      cwd,
      env: { ...process.env, ...env },
      stdio: [input === undefined ? "ignore" : "pipe", "pipe", "pipe"],
    });
    children.add(child);
    let out = "";
    let err = "";
    child.stdout.on("data", (d) => {
      out += d;
      if (!quiet) process.stdout.write(d);
    });
    child.stderr.on("data", (d) => {
      err += d;
      if (!quiet) process.stderr.write(d);
    });
    if (input !== undefined) child.stdin.end(input);
    child.on("error", reject);
    child.on("close", (code) => {
      children.delete(child);
      if (code === 0) resolve(out);
      else reject(new Error(`${cmd} ${args.join(" ")} exited ${code}\n${err.slice(-2000)}`));
    });
  });
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const lines = (s) =>
  s
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);
const say = (msg) => console.log(`perf-bench: ${msg}`);

async function inventory() {
  const tryRun = async (cmd, args) =>
    lines(await run(cmd, args, { cleaningUp: true }).catch(() => ""));
  return {
    containers: await tryRun("docker", [
      "ps",
      "-a",
      "--filter",
      `name=${PROJECT}-`,
      "--format",
      "{{.Names}}",
    ]),
    volumes: (await tryRun("docker", ["volume", "ls", "--format", "{{.Name}}"])).filter(
      (v) => v === VOLUME,
    ),
    images: (await tryRun("docker", ["images", "--format", "{{.Repository}}:{{.Tag}}"])).filter(
      (i) => IMAGES.some((n) => i.startsWith(`${n}:`)),
    ),
    worktrees: (await tryRun("git", ["worktree", "list", "--porcelain"])).filter((l) =>
      l.startsWith("worktree "),
    ),
  };
}

/** HEAD plus a hash of everything uncommitted, to notice the working tree changing mid-run. */
async function treeState() {
  const head = (await run("git", ["rev-parse", "--short", "HEAD"])).trim();
  const status = await run("git", ["status", "--porcelain"]);
  const diff = await run("git", ["diff", "HEAD"]);
  return `${head}+${createHash("sha256")
    .update(status + diff)
    .digest("hex")
    .slice(0, 10)}`;
}

/** Changed since the branch left main (the merge base): a branch behind main isn't blamed for
 * main's changes. */
async function changedPaths() {
  const base = (await run("git", ["merge-base", "origin/main", "HEAD"])).trim();
  const diff = lines(await run("git", ["diff", "--name-only", "--no-renames", base]));
  const untracked = lines(await run("git", ["ls-files", "--others", "--exclude-standard"]));
  return [...new Set([...diff, ...untracked])];
}

async function main(argv) {
  let args;
  try {
    args = parseArgs(argv);
  } catch (error) {
    say(
      `${error.message}. Usage: pnpm perf:bench [--full] [--against-itself] [--report <file>] [--pr <N>]`,
    );
    return 1;
  }
  const { full, againstItself } = args;
  const pr = args.pr ? `#${args.pr.replace(/^#/, "")}` : "#PR";
  const branchName = (await run("git", ["branch", "--show-current"])).trim() || "detached";
  const reportPath =
    args.report ?? join(tmpdir(), `perf-bench-${branchName.replaceAll("/", "-")}.md`);
  const tmp = mkdtempSync(join(tmpdir(), "perf-bench-"));
  const worktree = join(tmp, "main");
  const phases = [];
  const phase = async (name, fn) => {
    say(`${name}…`);
    const started = performance.now();
    try {
      return await fn();
    } finally {
      phases.push({ name, seconds: (performance.now() - started) / 1000 });
    }
  };

  // macOS: keep the machine from idle-sleeping until this process exits (a lid close still
  // sleeps it; the stall check catches that).
  if (process.platform === "darwin")
    spawn("caffeinate", ["-i", "-w", String(process.pid)], { stdio: "ignore" })
      .on("error", () => say("caffeinate isn't available: keep the machine awake yourself"))
      .unref();

  const before = await inventory();
  // One cleanup, shared: a signal and main's `finally` both wait for the same one to finish.
  let cleaning;
  const cleanup = () => {
    cleaning ??= removeEverything();
    return cleaning;
  };
  const removeEverything = async () => {
    for (const child of children) child.kill("SIGTERM");
    say("cleaning up…");
    const quietly = (cmd, args) => run(cmd, args, { cleaningUp: true }).catch(() => {});
    await quietly("docker", ["compose", "-p", PROJECT, "down", "--remove-orphans"]);
    await quietly("docker", ["volume", "rm", VOLUME]);
    for (const image of IMAGES)
      for (const tag of ["main", "branch"])
        await quietly("docker", ["image", "rm", `${image}:${tag}`]);
    await quietly("git", ["worktree", "remove", "--force", worktree]);
    await quietly("git", ["worktree", "prune"]);
    rmSync(tmp, { recursive: true, force: true });
  };
  // Stops the run's commands; main's `finally` cleans up and main returns 130.
  const onSignal = (signal) => {
    say(`${signal}: stopping`);
    interrupted = signal;
    for (const child of children) child.kill("SIGTERM");
  };
  process.once("SIGINT", onSignal);
  process.once("SIGTERM", onSignal);

  const failures = [];
  let result;
  try {
    // Preflight: nothing from an earlier run, and the coverage answer before 15 minutes of work.
    const minutes = RUN_MINUTES[full ? "full" : "quick"];
    if (nearMidnight(new Date(), minutes))
      throw new Error(
        `too close to midnight UTC: a ${full ? "full" : "quick"} run takes up to ${minutes} min ` +
          "and must start after 00:15 and end before 23:50 UTC",
      );
    if (before.containers.length || before.volumes.length)
      throw new Error(
        `left over from an earlier run: ${[...before.containers, ...before.volumes].join(", ")}. ` +
          `Remove with: docker compose -p ${PROJECT} down && docker volume rm ${VOLUME}`,
      );
    await run("git", ["fetch", "origin", "main"]);
    const coverageMap = JSON.parse(
      readFileSync(join(ROOT, "scripts/perf/perf-bench-coverage.json"), "utf8"),
    );
    const covered = coveredEndpoints(
      readFileSync(join(ROOT, LOAD, "run.ts"), "utf8"),
      readFileSync(join(ROOT, LOAD, "queries.ts"), "utf8"),
    );
    // Main against itself changes nothing, so there's nothing to cover.
    const missing = againstItself ? [] : uncovered(await changedPaths(), coverageMap, covered);
    for (const u of missing) say(`NOT MEASURED: ${u.endpoint} (${u.path} changed)`);
    const startState = await treeState();
    const mainCommit = (await run("git", ["rev-parse", "--short", "origin/main"])).trim();

    // Image ids, by tag, as built: every measurement checks the containers run exactly these.
    const imageIds = {};
    await phase("build", async () => {
      await run("git", ["worktree", "add", "--detach", worktree, "origin/main"]);
      const build = (tag, target, dir) =>
        run("docker", [
          "build",
          "-q",
          ...(target ? ["--target", target] : []),
          "-t",
          tag,
          "-f",
          join(dir, "apps/api/Dockerfile"),
          dir,
        ]);
      await build("forkyou-perf-api:main", null, worktree);
      await build("forkyou-perf-tools:main", "build", worktree);
      if (againstItself) {
        await run("docker", ["tag", "forkyou-perf-api:main", "forkyou-perf-api:branch"]);
        await run("docker", ["tag", "forkyou-perf-tools:main", "forkyou-perf-tools:branch"]);
      } else {
        await build("forkyou-perf-api:branch", null, ROOT);
        await build("forkyou-perf-tools:branch", "build", ROOT);
      }
      for (const image of IMAGES)
        for (const side of ["main", "branch"])
          imageIds[`${image}:${side}`] = (
            await run("docker", ["image", "inspect", "-f", "{{.Id}}", `${image}:${side}`])
          ).trim();
    });

    writeFileSync(
      join(tmp, "load.yml"),
      `services:
  postgres: { cpus: "1", mem_limit: 2g, volumes: ["loadpg:/var/lib/postgresql/data"] }
  api: { cpus: "1", mem_limit: 1g, image: "forkyou-perf-api:\${API_IMAGE}", pull_policy: never }
volumes:
  loadpg: { name: ${VOLUME} }
`,
    );
    const compose = (side, ...args) =>
      run(
        "docker",
        [
          "compose",
          "-p",
          PROJECT,
          "-f",
          "docker-compose.yml",
          "-f",
          join(tmp, "load.yml"),
          ...args,
        ],
        { env: { API_IMAGE: side, POSTGRES_PORT: "5434", API_PORT: "4100" } },
      );
    const up = (side) => compose(side, "up", "-d", "--no-build", "--wait", "postgres", "api");
    // Queries are timed with the API stopped: its background refreshes share Postgres's one CPU.
    const stopApi = (side) => compose(side, "stop", "api");
    // The API container's image, and the tools image the queries run in, must be this side's build.
    const expectImage = async (side) => {
      const api = (await run("docker", ["inspect", "-f", "{{.Image}}", API])).trim();
      const tools = (
        await run("docker", ["image", "inspect", "-f", "{{.Id}}", `forkyou-perf-tools:${side}`])
      ).trim();
      if (api !== imageIds[`forkyou-perf-api:${side}`])
        throw new Error(`the API runs ${api}, not ${side}'s build: not measuring`);
      if (tools !== imageIds[`forkyou-perf-tools:${side}`])
        throw new Error(
          `forkyou-perf-tools:${side} isn't the image built for ${side}: not measuring`,
        );
    };
    const psql = (sql, db = "forkyou_v2") =>
      run(
        "docker",
        ["exec", "-i", PG, "psql", "-U", "forkyou", "-d", db, "-At", "-v", "ON_ERROR_STOP=1"],
        {
          input: sql,
        },
      );

    const rows = await phase("stack up and seed", async () => {
      await up("main");
      await psql(readFileSync(join(ROOT, LOAD, "seed.sql"), "utf8"));
      await psql(readFileSync(join(ROOT, LOAD, "heavy-user.sql"), "utf8"));
      // Both builds should do the same work: without this, main's load test makes everyone's
      // first upload of the day and earns every badge, and the branch's gets the cheap path.
      // A one-second session at midnight starts today for every load user, then main's
      // award-badges script awards what the history has earned.
      await psql(`begin;
insert into coding_sessions (id, user_id, started_at, ended_at, duration_seconds, language, project, editor)
select gen_random_uuid(), id, date_trunc('day', now()), date_trunc('day', now()) + interval '1 second',
       1, 'typescript', 'project-0', 'vscode'
from users where username like 'load%';
insert into daily_stats (user_id, day, language, seconds)
select id, (now() at time zone 'UTC')::date, 'typescript', 1 from users where username like 'load%';
commit;`);
      await run("docker", [
        "run",
        "--rm",
        "--network",
        `${PROJECT}_default`,
        "-e",
        "DATABASE_URL=postgres://forkyou:forkyou@postgres:5432/forkyou_v2",
        "-w",
        "/repo/apps/api",
        "forkyou-perf-tools:main",
        "node_modules/.bin/tsx",
        "scripts/award-badges.ts",
      ]);
      const [users, sessions, heavy, friendships, dailyCounts] = lines(
        await psql(`select count(*) from users where username like 'load%';
select count(*) from coding_sessions where user_id in (select id from users where username like 'load%');
select count(*) from coding_sessions where user_id = (select id from users where username = 'heavy');
select count(*) from friendships;
select min(counts) from (
  select count(distinct n) as counts from (
    select date_trunc('day', started_at) as day, count(*) as n from coding_sessions
    where duration_seconds = 240 and user_id in (select id from users where username like 'load%')
    group by user_id, 1
  ) per_user_day
  group by day
) per_day;`),
      ).map(Number);
      const counts = {
        users,
        sessions,
        "heavy user's sessions": heavy,
        friendships,
        "fewest different session counts on a day": dailyCounts,
      };
      if (
        users !== 2000 ||
        heavy !== 32850 ||
        // 0-89 a day for each user and day: 2.67 million on average, give or take about 10,000.
        sessions < 2_600_000 ||
        sessions > 2_750_000 ||
        !friendships ||
        // One count shared by every user would make every board a tie (#233). Counted per seeded
        // day (its 240 s sessions), not from now(), so a seed that crosses midnight still passes.
        dailyCounts < 50
      )
        throw new Error(`seeded data isn't as expected: ${JSON.stringify(counts)}`);
      return counts;
    });

    // Each run starts from this copy of the seeded database, with Postgres restarted, so none
    // inherits another's writes or caches.
    await phase("template", async () => {
      await stopApi("main");
      await psql("vacuum analyze;");
      await psql(`create database ${TEMPLATE} template forkyou_v2;`, "postgres");
    });
    const freshDatabase = async (side) => {
      await stopApi(side);
      await psql(
        `drop database forkyou_v2 with (force);
create database forkyou_v2 template ${TEMPLATE};`,
        "postgres",
      );
      await compose(side, "restart", "postgres");
      await up(side); // the branch's migrations run here, on each fresh copy
    };

    const queriesFile = join(ROOT, LOAD, "queries.ts");
    let queriesNote = "the branch's queries.ts on both builds";
    const timeQueries = async (side, own) => {
      await expectImage(side);
      const out = await run("docker", [
        "run",
        "--rm",
        "--cpus",
        "1",
        "--network",
        `${PROJECT}_default`,
        "-e",
        "DATABASE_URL=postgres://forkyou:forkyou@postgres:5432/forkyou_v2",
        ...(own ? [] : ["-v", `${queriesFile}:/repo/${LOAD}/queries.ts:ro`]),
        "-w",
        "/repo/apps/api",
        `forkyou-perf-tools:${side}`,
        "node_modules/.bin/tsx",
        "scripts/load/queries.ts",
      ]);
      const line = out.split("\n").find((l) => l.startsWith("PERF_JSON "));
      if (!line) throw new Error(`queries.ts printed no PERF_JSON line:\n${out.slice(-1000)}`);
      const parsed = JSON.parse(line.slice("PERF_JSON ".length));
      if (parsed.jit !== "off") throw new Error(`queries ran with jit=${parsed.jit}, expected off`);
      return parsed.results;
    };
    const mainQueries = async () => {
      try {
        return await timeQueries("main", false);
      } catch (branchCopy) {
        try {
          queriesNote = "main's own queries.ts on main (the branch's failed there)";
          return await timeQueries("main", true);
        } catch {
          queriesNote = `no baseline: queries.ts didn't run on main (${String(branchCopy.message).split("\n")[0]})`;
          return [];
        }
      }
    };

    const loadTest = async (side, n) => {
      const runs = [];
      for (const { speed, durationS } of full ? MODES.full : MODES.quick) {
        await expectImage(side);
        const jsonFile = join(tmp, `load-${n}-${side}-${speed}.json`);
        const cpu = { api: [], postgres: [] };
        let sampling = true;
        const sampler = (async () => {
          const started = Date.now();
          while (sampling) {
            const out = await run("docker", [
              "stats",
              "--no-stream",
              "--format",
              "{{.Name}}\t{{.CPUPerc}}",
              API,
              PG,
            ]).catch(() => "");
            if (Date.now() - started > WARMUP_S * 1000)
              for (const [name, perc] of lines(out).map((l) => l.split("\t")))
                (name === API ? cpu.api : cpu.postgres).push(Number.parseFloat(perc));
            await sleep(5000);
          }
        })();
        await run("pnpm", ["--filter", "@forkyou/api", "exec", "tsx", "scripts/load/run.ts"], {
          env: {
            BASE_URL,
            CLIENTS: "800",
            SPEED: String(speed),
            WARMUP_S: String(WARMUP_S),
            DURATION_S: String(durationS),
            REPORT_JSON: jsonFile,
          },
        }).finally(() => {
          sampling = false;
        });
        await sampler;
        const avg = (v) => v.reduce((a, b) => a + b, 0) / (v.length || 1);
        const report = JSON.parse(readFileSync(jsonFile, "utf8"));
        runs.push({
          speed,
          report,
          cpu: {
            api: { avg: avg(cpu.api), peak: Math.max(0, ...cpu.api) },
            postgres: { avg: avg(cpu.postgres), peak: Math.max(0, ...cpu.postgres) },
          },
        });
      }
      return runs;
    };

    const runs = { main: [], branch: [] };
    for (const [i, side] of ORDER.entries()) {
      const label = `run ${i + 1} (${side})`;
      await phase(`${label}: fresh database`, () => freshDatabase(side));
      await stopApi(side);
      const queries = await phase(`${label}: queries`, () =>
        side === "main" ? mainQueries() : timeQueries("branch", false),
      );
      await up(side);
      const load = await phase(`${label}: load`, () => loadTest(side, i + 1));
      for (const r of load)
        for (const e of non2xx(r.report)) failures.push(`${label} ${r.speed}×: ${e}`);
      runs[side].push({ queries, load });
    }
    for (const stall of stalls(phases))
      failures.push(`unstable run (did the machine sleep?), rerun: ${stall}`);
    const mainSide = combine(runs.main);
    const branchSide = combine(runs.branch);
    const noise = compare(combine([runs.main[0]]), combine([runs.main[1]]), { full });
    const endState = await treeState();
    if (endState !== startState)
      say(`the working tree changed during the run: the numbers are for ${startState}`);

    const comparisons = compare(mainSide, branchSide, { full, noise: noiseGaps(noise) });
    const v = verdict(comparisons, failures);
    const changed = new Set(comparisons.filter((c) => c.result !== "same").map((c) => c.name));
    result = {
      verdict: v,
      uncovered: missing,
      mode: full ? "full" : "quick",
      againstItself,
      mainCommit,
      branchRef: againstItself ? `main again (${mainCommit})` : `${branchName} at ${startState}`,
      rows,
      queriesNote,
      phases,
      comparisons,
      noise,
      errors: failures,
      docRows: docRows(branchSide, changed, pr),
      raw: runs,
    };
  } catch (error) {
    failures.push(String(error.message ?? error));
  } finally {
    await cleanup();
  }

  const left = leftovers(before, await inventory());
  if (interrupted) {
    say(left.length ? `left over:\n  ${left.join("\n  ")}` : "clean.");
    return 130;
  }
  if (!result) {
    say(`FAILED: ${failures.join("\n")}`);
    say(`phases: ${phases.map((p) => `${p.name} ${Math.round(p.seconds)} s`).join(", ")}`);
    say(left.length ? `left over:\n  ${left.join("\n  ")}` : "cleanup: clean.");
    return 1;
  }
  result.leftovers = left;
  writeFileSync(
    reportPath,
    `${renderReport(result)}\n<details><summary>Raw results</summary>\n\n\`\`\`json\n${JSON.stringify(result.raw)}\n\`\`\`\n\n</details>\n`,
  );
  console.log("");
  if (result.uncovered.length) {
    console.log("NOT MEASURED, investigate by hand:");
    for (const u of result.uncovered) console.log(`  ${u.endpoint} (${u.path})`);
  }
  console.log(
    `Verdict: ${result.verdict.verdict}${result.uncovered.length ? " (incomplete)" : ""}`,
  );
  for (const b of result.verdict.because) console.log(`  ${b}`);
  console.log("\nNoise between main's two runs (largest change, largest difference):");
  for (const [kind, n] of Object.entries(noiseSummary(result.noise)))
    console.log(
      `  ${kind}: ${Math.round(n.maxRel * 100)}% / ${ms(n.maxAbs)} (${n.metrics} metrics)`,
    );
  console.log("\nFor docs/performance.md:");
  console.log(result.docRows.length ? result.docRows.join("\n") : "  No rows to change.");
  console.log(
    `\nSeed took ${Math.round(phases.find((p) => p.name === "stack up and seed")?.seconds ?? 0)} s`,
  );
  console.log(left.length ? `Left over:\n  ${left.join("\n  ")}` : "Cleanup: clean.");
  console.log(`Report: ${reportPath}`);
  if (left.length || result.verdict.verdict === "Failed") return 1;
  return result.uncovered.length ? 2 : 0;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  main(process.argv.slice(2)).then((code) => process.exit(code));
}
