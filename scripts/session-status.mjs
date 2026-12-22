#!/usr/bin/env node
/**
 * Prints where the work stands when a Claude Code session starts (the SessionStart hook in
 * .claude/settings.json): the branch and its uncommitted files, the branch's open PR and its CI,
 * the next open issue on the launch plan (#67) and the open issues that aren't on it. Everything
 * comes from git and GitHub, so it's never stale the way a hand-written note gets. Without `gh`
 * (or offline, or on output it doesn't understand) it prints only what it can, and it always
 * exits 0: it must never fail a session.
 *
 *   node scripts/session-status.mjs
 */
import { execFile } from "node:child_process";
import { pathToFileURL } from "node:url";
import { promisify } from "node:util";

const run = promisify(execFile);
const PLAN_ISSUE = 67;

/**
 * The plan's items in order, from lines like `- [ ] #68 API: invite-only access (needs #39)`:
 * each issue's number, its title as written, and the issues it needs.
 */
export function planItems(body) {
  return body
    .split("\n")
    .map((line) => /^- \[[ xX]\] #(\d+)\s+(.*)$/.exec(line.trim()))
    .filter(Boolean)
    .map(([, number, title]) => ({
      number: Number(number),
      title: title.trim(),
      needs: [...title.matchAll(/needs #(\d+)/g)].map((m) => Number(m[1])),
    }));
}

/** The first plan item whose issue is open and whose needs are all closed, or null. */
export function nextItem(items, openNumbers) {
  const open = new Set(openNumbers);
  return items.find((i) => open.has(i.number) && i.needs.every((n) => !open.has(n))) ?? null;
}

/** Open issues that aren't on the plan, lowest number first, at most `max`. */
export function offPlan(items, openNumbers, max = 12) {
  const planned = new Set(items.map((i) => i.number));
  return openNumbers
    .filter((n) => n !== PLAN_ISSUE && !planned.has(n))
    .sort((a, b) => a - b)
    .slice(0, max);
}

/** One word for a PR's checks: failing, running, passing or none. */
export function ciState(rollup) {
  const checks = rollup ?? [];
  if (checks.length === 0) return "none";
  const outcome = (c) => c.conclusion ?? c.state ?? "";
  // A pass is only these; any other finished outcome (STARTUP_FAILURE, ACTION_REQUIRED…) fails.
  const passed = ["SUCCESS", "SKIPPED", "NEUTRAL"];
  const waiting = ["PENDING", "EXPECTED"];
  const finished = (c) => !c.status || c.status === "COMPLETED";
  const failed = (c) => finished(c) && ![...passed, ...waiting].includes(outcome(c));
  if (checks.some(failed)) return "failing";
  if (checks.some((c) => !finished(c) || waiting.includes(outcome(c)))) return "running";
  return "passing";
}

/** `git status --porcelain` as "clean" or "3 changed, 1 untracked". */
export function workingTree(porcelain) {
  const lines = porcelain.split("\n").filter(Boolean);
  const untracked = lines.filter((l) => l.startsWith("??")).length;
  const changed = lines.length - untracked;
  if (lines.length === 0) return "clean";
  return [changed && `${changed} changed`, untracked && `${untracked} untracked`]
    .filter(Boolean)
    .join(", ");
}

/** Runs a command and returns its stdout, or null if it fails or takes over 8 s. */
async function output(cmd, args) {
  try {
    return (await run(cmd, args, { timeout: 8000 })).stdout;
  } catch {
    return null;
  }
}

/** JSON.parse that returns null instead of throwing. */
function parse(text) {
  try {
    return text ? JSON.parse(text) : null;
  } catch {
    return null;
  }
}

/**
 * The lines to print, from each command's raw output (null when it failed). Never throws: output
 * it doesn't understand leaves its line out, or says it's unknown.
 */
export function summarize({ branch, porcelain, pr, plan, open }) {
  const lines = [];
  const name = branch === null ? "?" : branch.trim() || "(detached)";
  lines.push(`Branch: ${name} (${porcelain === null ? "?" : workingTree(porcelain)})`);
  const p = parse(pr);
  if (p?.state === "OPEN" && typeof p.number === "number") {
    lines.push(`Open PR: #${p.number} ${p.title}, CI ${ciState(p.statusCheckRollup)} (${p.url})`);
  } else {
    lines.push("Open PR: none for this branch (or gh unavailable)");
  }
  const body = parse(plan)?.body;
  const issues = parse(open);
  if (typeof body === "string" && Array.isArray(issues)) {
    const items = planItems(body);
    const openNumbers = issues.map((i) => i?.number).filter((n) => typeof n === "number");
    const next = nextItem(items, openNumbers);
    lines.push(
      next
        ? `Next on the launch plan (#${PLAN_ISSUE}): #${next.number} ${next.title}`
        : `Launch plan (#${PLAN_ISSUE}): nothing open that's ready to start`,
    );
    const others = offPlan(items, openNumbers);
    if (others.length)
      lines.push(`Open, not on the plan: ${others.map((n) => `#${n}`).join(", ")}`);
  }
  return lines;
}

async function main() {
  const [branch, porcelain, pr, plan, open] = await Promise.all([
    output("git", ["branch", "--show-current"]),
    output("git", ["status", "--porcelain"]),
    output("gh", ["pr", "view", "--json", "number,title,url,state,statusCheckRollup"]),
    output("gh", ["issue", "view", String(PLAN_ISSUE), "--json", "body"]),
    output("gh", ["issue", "list", "--state", "open", "--limit", "500", "--json", "number"]),
  ]);
  console.log(summarize({ branch, porcelain, pr, plan, open }).join("\n"));
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  try {
    await main();
  } catch (err) {
    console.log(`Session status unavailable: ${err.message}`);
  }
}
