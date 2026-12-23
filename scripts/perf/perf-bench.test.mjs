import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";
import { BUSY_SERVICES } from "../checks/reviews-needed.mjs";
import { repoRoot } from "../repo-root.mjs";
import {
  classify,
  combine,
  compare,
  coveredEndpoints,
  docRows,
  leftovers,
  ms,
  nearMidnight,
  noiseGaps,
  noiseSummary,
  non2xx,
  parseArgs,
  percentile,
  renderReport,
  stalls,
  summarize,
  uncovered,
  verdict,
} from "./perf-bench.mjs";

describe("percentile", () => {
  it("takes the nearest rank, whatever the input order", () => {
    const values = [5, 1, 4, 2, 3, 10, 9, 8, 7, 6];
    assert.equal(percentile(values, 50), 5);
    assert.equal(percentile(values, 95), 10);
    assert.equal(percentile(values, 10), 1);
  });
  it("is the only value for one sample, and NaN for none", () => {
    assert.equal(percentile([7], 99), 7);
    assert.ok(Number.isNaN(percentile([], 50)));
  });
});

describe("summarize", () => {
  it("gives count, p50, p95 and p99", () => {
    const values = Array.from({ length: 100 }, (_, i) => i + 1);
    assert.deepEqual(summarize(values), { n: 100, p50: 50, p95: 95, p99: 99 });
  });
});

describe("classify", () => {
  it("calls a change under 15 % or 2 ms the same", () => {
    assert.equal(classify(100, 114), "same"); // +14 %
    assert.equal(classify(4, 5.9), "same"); // +48 % but +1.9 ms
    assert.equal(classify(100, 86), "same");
  });
  it("calls a change past both floors and twice its noise slower or faster", () => {
    assert.equal(classify(10, 12.5, 1), "slower"); // +25 %, +2.5 ms > 2 × 1 ms
    assert.equal(classify(10, 7.5, 1), "faster");
  });
  it("calls a change within twice its noise the same, however large", () => {
    assert.equal(classify(10, 14, 2), "same"); // +4 ms, not past 2 × 2 ms
    assert.equal(classify(10, 14, 1.9), "slower");
  });
  it("calls it needs work past +50 % and +5 ms, whatever the noise", () => {
    assert.equal(classify(10, 16, 100), "needs-work");
    assert.equal(classify(8, 12.5), "slower"); // +56 % but +4.5 ms
    assert.equal(classify(100, 140), "slower"); // +40 ms but +40 %
  });
  it("judges a change from zero by its absolute size", () => {
    assert.equal(classify(0, 6), "needs-work");
    assert.equal(classify(0, 0), "same");
  });
});

const load = (endpoints, cpu = 10, statuses = {}) => ({
  report: { endpoints, statuses },
  cpu: { api: { avg: cpu }, postgres: { avg: cpu } },
});

describe("compare", () => {
  const main = {
    queries: [{ name: "leaderboard day", at: "12:00", ms: [10, 10, 10] }],
    load: [{ speed: 1, ...load({ "GET /v1/me/today": { p50: 3, p99: 9 } }) }],
  };
  const branch = {
    queries: [
      { name: "leaderboard day", at: "12:00", ms: [20, 20, 20] },
      { name: "new query", at: "12:00", ms: [1] },
    ],
    load: [{ speed: 1, ...load({ "GET /v1/me/today": { p50: 3, p99: 50 } }) }],
  };
  it("compares query p50s, skipping queries main has no baseline for", () => {
    const [query] = compare(combine([main]), combine([branch]), { full: false });
    assert.deepEqual(query, {
      kind: "query",
      name: "leaderboard day @12:00",
      main: 10,
      branch: 20,
      mainP95: 10,
      branchP95: 20,
      noise: 0,
      result: "needs-work",
    });
  });
  it("judges load p99 only in full mode", () => {
    const quick = compare(combine([main]), combine([branch]), { full: false }).map(
      (c) => `${c.kind} ${c.name} ${c.result}`,
    );
    assert.deepEqual(quick, [
      "query leaderboard day @12:00 needs-work",
      "loadP50 GET /v1/me/today 1× same",
      "cpu api CPU average 1× same",
      "cpu postgres CPU average 1× same",
    ]);
    const full = compare(combine([main]), combine([branch]), { full: true }).filter(
      (c) => c.kind === "loadP99",
    );
    assert.deepEqual(
      full.map((c) => [c.name, c.result]),
      [["GET /v1/me/today 1×", "needs-work"]],
    );
  });
});

describe("combine", () => {
  const run = (queryMs, p50, cpu) => ({
    queries: [{ name: "a", at: "12:00", ms: queryMs }],
    load: [{ speed: 1, ...load({ "GET /v1/me/today": { n: 10, p50, p95: p50, p99: p50 } }, cpu) }],
  });
  it("averages each build's runs: query percentiles, endpoint percentiles, CPU", () => {
    const combined = combine([run([10, 10, 30], 4, 10), run([20, 20, 40], 6, 20)]);
    assert.deepEqual(combined, {
      queries: [{ name: "a", at: "12:00", p50: 15, p95: 35 }],
      load: [
        {
          speed: 1,
          report: { endpoints: { "GET /v1/me/today": { n: 20, p50: 5, p95: 5, p99: 5 } } },
          cpu: { api: { avg: 15 }, postgres: { avg: 15 } },
        },
      ],
    });
  });
  it("leaves out a query one of the runs doesn't have", () => {
    const missing = { ...run([1], 1, 1), queries: [] };
    assert.deepEqual(combine([run([1], 1, 1), missing]).queries, []);
  });
});

describe("noiseGaps", () => {
  it("is each metric's distance between main's two runs, and feeds compare", () => {
    const gaps = noiseGaps([{ name: "a @12:00", main: 10, branch: 7 }]);
    assert.deepEqual([...gaps], [["a @12:00", 3]]);
    const side = (p50) => ({ queries: [{ name: "a", at: "12:00", p50, p95: p50 }], load: [] });
    const [c] = compare(side(10), side(14), { full: false, noise: gaps });
    assert.deepEqual([c.noise, c.result], [3, "same"]); // +40 %, +4 ms, not past 2 × 3 ms
  });
});

describe("noiseSummary", () => {
  it("gives the largest change in percent and in ms, by kind", () => {
    const comparisons = [
      { kind: "query", main: 10, branch: 12, result: "slower" },
      { kind: "query", main: 100, branch: 95, result: "same" },
      { kind: "cpu", main: 8, branch: 8, result: "same" },
    ];
    assert.deepEqual(noiseSummary(comparisons), {
      query: { metrics: 2, maxRel: 0.19999999999999996, maxAbs: 5 },
      cpu: { metrics: 1, maxRel: 0, maxAbs: 0 },
    });
  });
});

describe("non2xx", () => {
  it("lists every status that isn't 2xx, network errors included", () => {
    const report = {
      statuses: {
        "POST /v1/sessions": { 200: 10, 429: 2 },
        "GET /v1/leaderboard": { 200: 5, "error:fetch failed": 1 },
      },
    };
    assert.deepEqual(non2xx(report), [
      "POST /v1/sessions: 429 × 2",
      "GET /v1/leaderboard: error:fetch failed × 1",
    ]);
  });
});

describe("non2xx's expected answers", () => {
  it("lets a profile's 404s pass up to 10 % of its requests, and no other status there", () => {
    const report = { statuses: { "GET /v1/users/:username": { 200: 89, 404: 10, 500: 1 } } };
    assert.deepEqual(non2xx(report), ["GET /v1/users/:username: 500 × 1"]);
  });
  it("fails a profile's 404s past 10 % of its requests", () => {
    const report = { statuses: { "GET /v1/users/:username": { 200: 80, 404: 20 } } };
    assert.deepEqual(non2xx(report), ["GET /v1/users/:username: 404 × 20"]);
  });
});

describe("nearMidnight", () => {
  const at = (hhmm) => new Date(`2026-12-22T${hhmm}:00.000Z`);
  it("refuses a run that would touch 23:50 to 00:15 UTC, by its length", () => {
    const times = ["00:14", "00:15", "12:00", "23:19", "23:20", "23:59"];
    assert.deepEqual(
      times.map((t) => nearMidnight(at(t), 30)),
      [true, false, false, false, true, true],
    );
    assert.deepEqual(
      ["22:34", "22:35"].map((t) => nearMidnight(at(t), 75)),
      [false, true],
    );
  });
});

describe("stalls", () => {
  const p = (name, seconds) => ({ name, seconds });
  it("names a step that took over twice as long, and 30 s longer, in one of a build's runs", () => {
    const phases = [
      p("build", 7),
      p("run 1 (main): queries", 77),
      p("run 2 (branch): queries", 79),
      p("run 3 (branch): queries", 80),
      p("run 4 (main): queries", 1165),
      p("run 1 (main): fresh database", 10),
      p("run 4 (main): fresh database", 25),
    ];
    assert.deepEqual(stalls(phases), ["main: queries took 1165 s in one run, 77 s in the other"]);
  });
  it("lets ordinary variation pass", () => {
    const phases = [p("run 1 (main): load", 156), p("run 4 (main): load", 151)];
    assert.deepEqual(stalls(phases), []);
  });
});

describe("parseArgs", () => {
  it("reads the flags and their values", () => {
    assert.deepEqual(parseArgs(["--full", "--report", "r.md", "--pr", "12"]), {
      full: true,
      againstItself: false,
      report: "r.md",
      pr: "12",
    });
  });
  it("stops on a typo or a missing value", () => {
    assert.throws(() => parseArgs(["--ful"]), /unknown argument: --ful/);
    assert.throws(() => parseArgs(["--report", "--full"]), /--report needs a value/);
  });
});

describe("verdict", () => {
  const c = (name, result) => ({ name, result });
  it("fails on any failure, whatever the numbers", () => {
    assert.deepEqual(verdict([c("a", "faster")], ["x: 500 × 1"]), {
      verdict: "Failed",
      because: ["x: 500 × 1"],
    });
  });
  it("takes the worst result, naming the metrics behind it", () => {
    const all = [c("a", "faster"), c("b", "slower"), c("d", "needs-work"), c("e", "same")];
    assert.deepEqual(verdict(all), { verdict: "Slower, needs work", because: ["d"] });
    assert.deepEqual(verdict(all.slice(0, 2)), { verdict: "Slower, acceptable", because: ["b"] });
    assert.deepEqual(verdict([c("a", "faster"), c("e", "same")]), {
      verdict: "Faster",
      because: ["a"],
    });
    assert.deepEqual(verdict([c("e", "same")]), { verdict: "No measurable change", because: [] });
  });
});

describe("coverage", () => {
  const runTs = `
    await call("POST /v1/presence", "/v1/presence", {});
    fixedRate("GET /v1/leaderboard", LEADERBOARD_RPS, () => "/v1/leaderboard");
    const endpoint = "GET /v1/me/events (ready)";`;
  const queriesTs = `{ name: "x", covers: "GET /v1/me/stats", at: "12:00" }`;
  it("reads run.ts's endpoint labels and queries.ts's covers", () => {
    assert.deepEqual([...coveredEndpoints(runTs, queriesTs)].sort(), [
      "GET /v1/leaderboard",
      "GET /v1/me/events",
      "GET /v1/me/stats",
      "POST /v1/presence",
    ]);
  });
  it("names each changed busy service's endpoint nothing measures", () => {
    const map = {
      "apps/api/src/services/stats.ts": ["GET /v1/me/stats", "GET /v1/me/today"],
      "apps/api/src/services/presence.ts": ["POST /v1/presence"],
    };
    const covered = coveredEndpoints(runTs, queriesTs);
    const changed = [
      "apps/api/src/services/stats.ts",
      "apps/api/src/services/presence.ts",
      "README.md",
    ];
    assert.deepEqual(uncovered(changed, map, covered), [
      { path: "apps/api/src/services/stats.ts", endpoint: "GET /v1/me/today" },
    ]);
  });
  it("maps exactly the busy services reviews-needed sends to perf-bench", () => {
    const map = JSON.parse(readFileSync(new URL("./perf-bench-coverage.json", import.meta.url)));
    assert.deepEqual(
      Object.keys(map).sort(),
      BUSY_SERVICES.map((s) => `apps/api/src/services/${s}.ts`).sort(),
    );
  });
  it("finds the real run.ts and queries.ts covering every mapped endpoint but the hourly job", () => {
    const read = (p) => readFileSync(join(repoRoot(), "apps/api/scripts/load", p), "utf8");
    const map = JSON.parse(readFileSync(new URL("./perf-bench-coverage.json", import.meta.url)));
    const missing = uncovered(
      Object.keys(map),
      map,
      coveredEndpoints(read("run.ts"), read("queries.ts")),
    );
    assert.deepEqual(
      missing.map((m) => m.endpoint),
      ["rank badges (hourly job)"],
    );
  });
});

describe("leftovers", () => {
  it("lists only what wasn't there at the start", () => {
    const before = { containers: [], images: ["forkyou-perf-api:old"] };
    const after = { containers: ["forkyou-load-api-1"], images: ["forkyou-perf-api:old"] };
    assert.deepEqual(leftovers(before, after), ["containers: forkyou-load-api-1"]);
  });
});

describe("ms", () => {
  it("writes one decimal under 20 ms and whole numbers above, like docs/performance.md", () => {
    assert.deepEqual(
      [ms(3), ms(16.84), ms(52.4), ms(109.6), ms(Number.NaN)],
      ["3.0", "16.8", "52", "110", "—"],
    );
  });
});

const q = (name, at, value) => ({ name, at, p50: value });

describe("docRows", () => {
  const branch = {
    queries: [
      ...["day", "week", "month"].flatMap((r, i) => [
        q(`leaderboard ${r}`, "12:00", 50 + i * 30),
        q(`leaderboard ${r}`, "00:30", 18 + i * 10),
        q(`leaderboard ${r}`, "18:00", 19 + i * 10),
      ]),
    ],
    load: [
      { speed: 1, ...load({ "GET /v1/me/today": { p50: 3, p99: 8.7 } }) },
      { speed: 5, ...load({ "GET /v1/me/today": { p50: 1.8, p99: 5.8 } }) },
    ],
  };
  it("gives only rows whose numbers changed, in the table's format", () => {
    const changed = new Set(["leaderboard week @12:00"]);
    assert.deepEqual(docRows(branch, changed, "#300"), [
      "| Leaderboard refresh, day / week / month | p50 at 12:00 UTC (the slowest hour) | 50 / 80 / 110 | #300 |",
    ]);
  });
  it("writes a range for two times of day", () => {
    const changed = new Set(["leaderboard day @18:00"]);
    assert.deepEqual(docRows(branch, changed, "#300"), [
      "| Leaderboard refresh, day / week / month | p50 at 00:30 and 18:00 UTC | 18.0–19.0 / 28–29 / 38–39 | #300 |",
    ]);
  });
  it("gives under-load rows from both speeds", () => {
    const changed = new Set(["GET /v1/me/today 5×"]);
    assert.deepEqual(docRows(branch, changed, "#300"), [
      "| `GET /v1/me/today` | under load, 1× · 5× | 3.0 / 8.7 · 1.8 / 5.8 | #300 |",
    ]);
  });
  it("leaves out a row with a value it didn't measure", () => {
    assert.deepEqual(docRows(branch, new Set(["badges, heavy user @12:00"]), "#300"), []);
  });
});

describe("renderReport", () => {
  it("leads with the verdict and what wasn't measured, and says when nothing is left over", () => {
    const report = renderReport({
      verdict: { verdict: "Slower, acceptable", because: ["leaderboard day @12:00"] },
      uncovered: [
        { path: "apps/api/src/services/rank-badges.ts", endpoint: "rank badges (hourly job)" },
      ],
      mode: "quick",
      againstItself: false,
      mainCommit: "abc1234",
      branchRef: "chore/x at def5678+0123456789",
      rows: { users: 2000 },
      queriesNote: "the branch's queries.ts on both builds",
      phases: [{ name: "build", seconds: 61.4 }],
      comparisons: [
        {
          kind: "query",
          name: "leaderboard day @12:00",
          main: 50,
          branch: 56,
          mainP95: 55,
          branchP95: 60,
          noise: 1.5,
          result: "slower",
        },
      ],
      noise: [
        { kind: "query", name: "leaderboard day @12:00", main: 50, branch: 52, result: "same" },
      ],
      errors: [],
      docRows: [],
      leftovers: [],
    });
    assert.equal(
      report,
      [
        "# perf-bench: Slower, acceptable",
        "",
        "**Not measured:** these changed services serve endpoints nothing here exercises:",
        "",
        "- rank badges (hourly job) (apps/api/src/services/rank-badges.ts)",
        "",
        "Because of:",
        "",
        "- leaderboard day @12:00",
        "",
        "## Setup",
        "",
        "- Mode: quick",
        "- main: abc1234; branch: chore/x at def5678+0123456789",
        "- Data: users 2,000",
        "- Limits: API 1 CPU / 1 GB, Postgres 1 CPU / 2 GB",
        "- Queries: the branch's queries.ts on both builds",
        "- Phases: build 61 s",
        "",
        "## Queries, p50 (p95) ms",
        "",
        "| Query @ UTC | main | branch | change | noise | result |",
        "| --- | --- | --- | --- | --- | --- |",
        "| leaderboard day @12:00 | 50 (55) | 56 (60) | +12% | 1.5 | slower |",
        "",
        "## Noise: main's two runs",
        "",
        "Each metric's noise is in the tables above. A change counts only past twice its noise.",
        "",
        "| Kind | metrics | largest change | largest difference |",
        "| --- | --- | --- | --- |",
        "| query | 1 | 4% | 2.0 |",
        "",
        "## Status codes",
        "",
        "All 2xx.",
        "",
        "## For docs/performance.md",
        "",
        "No rows to change.",
        "",
        "## Cleanup",
        "",
        "Clean.",
        "",
      ].join("\n"),
    );
  });
});
