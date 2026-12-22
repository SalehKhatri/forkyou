#!/usr/bin/env node
/**
 * Blocks a commit that would publish a secret or private detail (CLAUDE.md → This project is open
 * source). Run by the git hooks in .githooks/:
 *
 *   node scripts/check-private.mjs --staged          # the lines a commit adds
 *   node scripts/check-private.mjs --message <file>  # its message
 *   node scripts/check-private.mjs --range <base>...<head>  # a pull request's lines, in CI
 *
 * Secrets are matched by shape (API keys, tokens, private keys, passwords in URLs). Private details
 * are personal, so they're never listed here, in a public file: each clone keeps its own in
 * .git/info/private-terms (one per line, case-insensitive), and your git email is always included.
 * Text that is fine to publish though it contains a term, like the repository's own URL, goes in
 * .git/info/private-allow. Nothing found is ever printed in full.
 */
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

/** Hosts a password in a URL may point at: local development and the Compose service names. */
const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "0.0.0.0", "postgres", "db"]);

/** Values that are obviously stand-ins, so an example config line isn't mistaken for a secret. */
const PLACEHOLDER = /^(?:\$|<|\*+$|x+$|your[_-]|example|changeme|placeholder|password$|secret$)/i;

const SECRETS = [
  { kind: "ForkYou API key", pattern: /\bfy_[A-Za-z0-9_-]{40,}/ },
  {
    kind: "GitHub token",
    pattern: /\b(?:gh[pousr]_[A-Za-z0-9]{36,}|github_pat_[A-Za-z0-9_]{60,})/,
  },
  {
    kind: "API secret key",
    pattern: /\b(?:sk-(?:ant-)?[A-Za-z0-9_-]{24,}|sk_live_[A-Za-z0-9]{16,})/,
  },
  { kind: "Slack token", pattern: /\bxox[abprs]-[A-Za-z0-9-]{10,}/ },
  { kind: "Google API key", pattern: /\bAIza[0-9A-Za-z_-]{35}\b/ },
  { kind: "AWS access key", pattern: /\bAKIA[0-9A-Z]{16}\b/ },
  { kind: "private key", pattern: /-----BEGIN [A-Z ]*PRIVATE KEY-----/ },
  {
    kind: "client secret",
    pattern: /\b[a-z_]*client_secret["']?\s*[=:]\s*["']?([A-Za-z0-9_-]{16,})/i,
    value: 1,
  },
];

const URL_WITH_PASSWORD = /\b[a-z][a-z0-9+.-]*:\/\/[^\s:@/]+:([^\s@/]+)@([^\s/:?#]+)/gi;

/** "ghp_abcdef…" → "ghp_ab…": enough to find it, not enough to use it. */
export function mask(text) {
  return text.length <= 6 ? "…" : `${text.slice(0, 6)}…`;
}

/** The added lines of a unified diff, with the file and line number each lands on. */
export function addedLines(diff) {
  const lines = [];
  let file = null;
  let line = 0;
  let previous = "";
  for (const raw of diff.split("\n")) {
    // A file header is "+++ b/path" right after "--- a/path"; an added line that happens to start
    // with "++ " looks the same, so the line before tells them apart.
    if (raw.startsWith("+++ ") && previous.startsWith("--- ")) {
      file = raw === "+++ /dev/null" ? null : raw.slice(4).replace(/^b\//, "");
    } else if (raw.startsWith("@@")) {
      line = Number(/\+(\d+)/.exec(raw)?.[1] ?? 0);
    } else if (file && raw.startsWith("+")) {
      lines.push({ file, line, text: raw.slice(1) });
      line += 1;
    } else if (file && !raw.startsWith("-") && !raw.startsWith("\\")) {
      line += 1;
    }
    previous = raw;
  }
  return lines;
}

/**
 * The lines of a commit message that will be published: not git's # comments, not the diff that
 * `git commit -v` shows below the scissors line, and not trailers like Signed-off-by, which carry
 * the author's email on purpose (it's in every commit's author field anyway).
 */
export function messageLines(message) {
  const lines = [];
  for (const [i, text] of message.split("\n").entries()) {
    if (/^# -+ >8 -+$/.test(text)) break;
    if (text.startsWith("#") || /^(?:signed-off-by|co-authored-by):/i.test(text)) continue;
    lines.push({ file: "commit message", line: i + 1, text });
  }
  return lines;
}

/**
 * Every secret or private term in `lines`. `terms` are matched case-insensitively after removing
 * any `allow` text from the line, so "github.com/ada/forkyou" can be allowed while "ada" alone
 * is still caught.
 */
export function findProblems(lines, { terms = [], allow = [] } = {}) {
  const problems = [];
  const wanted = terms.map((t) => t.trim().toLowerCase()).filter(Boolean);
  const allowed = allow.map((a) => a.trim().toLowerCase()).filter(Boolean);
  for (const { file, line, text } of lines) {
    const where = { file, line };
    for (const { kind, pattern, value } of SECRETS) {
      const match = pattern.exec(text);
      if (match && !(value && PLACEHOLDER.test(match[value] ?? ""))) {
        problems.push({ ...where, kind, found: mask(match[0]) });
      }
    }
    for (const match of text.matchAll(URL_WITH_PASSWORD)) {
      const [, password, host] = match;
      if (!LOCAL_HOSTS.has(host.toLowerCase()) && !PLACEHOLDER.test(password)) {
        problems.push({ ...where, kind: "password in a URL", found: mask(match[0]) });
      }
    }
    let lower = text.toLowerCase();
    for (const a of allowed) lower = lower.replaceAll(a, " ");
    for (const term of wanted) {
      if (lower.includes(term))
        problems.push({ ...where, kind: "private term", found: mask(term) });
    }
  }
  return problems;
}

function git(...args) {
  return execFileSync("git", args, { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 }).trim();
}

/** One entry per line of a .git/info file, without blank lines or # comments. */
function localList(name) {
  const path = git("rev-parse", "--git-path", `info/${name}`);
  if (!existsSync(path)) return [];
  return readFileSync(path, "utf8")
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith("#"));
}

function main(argv) {
  let email = "";
  try {
    email = git("config", "user.email");
  } catch {}
  const options = {
    terms: [...localList("private-terms"), email],
    allow: localList("private-allow"),
  };

  let lines;
  if (argv[0] === "--staged") {
    // --text so a secret in a file git calls binary is still seen.
    const diff = git("diff", "--cached", "--unified=0", "--no-color", "--no-ext-diff", "--text");
    lines = addedLines(diff);
  } else if (argv[0] === "--message" && argv[1]) {
    lines = messageLines(readFileSync(argv[1], "utf8"));
  } else if (argv[0] === "--range" && argv[1]) {
    // CI, for a whole pull request: catches anything a skipped hook (--no-verify) let through.
    const diff = git("diff", argv[1], "--unified=0", "--no-color", "--no-ext-diff", "--text");
    lines = addedLines(diff);
  } else {
    console.error("Usage: check-private.mjs --staged | --message <file> | --range <base>...<head>");
    return 2;
  }

  const problems = findProblems(lines, options);
  if (problems.length === 0) return 0;
  console.error("Commit blocked: it would publish something private (CLAUDE.md → open source).\n");
  for (const p of problems) console.error(`  ${p.file}:${p.line}  ${p.kind}  (${p.found})`);
  console.error(
    "\nRemove it and commit again. A real secret that was ever committed must be rotated." +
      "\nIf it's fine to publish (say, the repository's own URL), add that exact text to" +
      `\n${git("rev-parse", "--git-path", "info/private-allow")}. Don't skip the hook with --no-verify.`,
  );
  return 1;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  process.exit(main(process.argv.slice(2)));
}
