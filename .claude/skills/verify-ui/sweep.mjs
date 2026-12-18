#!/usr/bin/env node
/**
 * Loads pages of the running web app in headless Chrome, in both themes and at several widths,
 * and reports what a person would notice: console errors, failed requests, broken images, the
 * page scrolling sideways, text spilling out of its box or cut off, and controls without a name.
 * Saves a full-page screenshot of each and a report.json. Used by the verify-ui skill.
 *
 *   node .claude/skills/verify-ui/sweep.mjs --pages /,/leaderboard --session-file <file>
 *
 * Options (all optional): --base http://localhost:3000, --pages / (comma-separated),
 * --widths 360,390,768,1280, --themes light,dark, --out <dir> (default: a temp folder),
 * --session-file <file holding an fy_session token> (or FY_SESSION in the environment),
 * --reduced-motion reduce (pages see prefers-reduced-motion: reduce),
 * --select <css selector> (screenshot only the first visible match, not the whole page),
 * --css <file> (inject this stylesheet after load: try a fix live, then compare with a run without).
 * Chrome comes from CHROME_PATH or the usual install locations. No dependencies: it speaks the
 * DevTools protocol over Node's built-in WebSocket (Node 22+).
 */
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const argv = process.argv.slice(2);
const args = {};
for (let i = 0; i < argv.length; i += 2) args[argv[i].replace(/^--/, "")] = argv[i + 1];
const base = new URL(args.base ?? "http://localhost:3000");
const pages = (args.pages ?? "/").split(",");
const widths = (args.widths ?? "360,390,768,1280").split(",").map(Number);
const themes = (args.themes ?? "light,dark").split(",");
const reducedMotion = args["reduced-motion"] === "reduce";
const select = args.select;
const injectCss = args.css ? readFileSync(args.css, "utf8") : null;
const out = args.out ?? mkdtempSync(join(tmpdir(), "forkyou-verify-ui-"));
// biome-ignore lint/suspicious/noUndeclaredEnvVars: a developer tool, not part of the app's env
const sessionFromEnv = process.env.FY_SESSION ?? "";
const session = (
  args["session-file"] ? readFileSync(args["session-file"], "utf8") : sessionFromEnv
).trim();
mkdirSync(out, { recursive: true });

const CHROMES = [
  // biome-ignore lint/suspicious/noUndeclaredEnvVars: a developer tool, not part of the app's env
  process.env.CHROME_PATH,
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/Applications/Chromium.app/Contents/MacOS/Chromium",
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
  "/usr/bin/chromium-browser",
];
const chromePath = CHROMES.find((p) => p && existsSync(p));
if (!chromePath) throw new Error("Chrome not found. Set CHROME_PATH.");

// ---------------------------------------------------------------- a minimal DevTools client

const profile = mkdtempSync(join(tmpdir(), "forkyou-verify-ui-profile-"));
let chrome;
let ws;

/** Starts headless Chrome and connects to it. Called inside the try, so a failure still cleans up. */
async function startChrome() {
  chrome = spawn(
    chromePath,
    [
      "--headless=new",
      "--remote-debugging-port=0",
      `--user-data-dir=${profile}`,
      "--no-first-run",
      "--hide-scrollbars",
      "about:blank",
    ],
    { stdio: ["ignore", "ignore", "pipe"] },
  );
  let timer;
  const wsUrl = await new Promise((resolve, reject) => {
    let buffer = "";
    chrome.stderr.on("data", (chunk) => {
      buffer += chunk;
      const match = /DevTools listening on (ws:\/\/\S+)/.exec(buffer);
      if (match) resolve(match[1]);
    });
    chrome.on("exit", (code) => reject(new Error(`Chrome exited (${code}) before it was ready`)));
    timer = setTimeout(() => reject(new Error("Chrome didn't start within 20 s")), 20_000);
  }).finally(() => clearTimeout(timer));
  ws = new WebSocket(wsUrl);
  await new Promise((resolve, reject) => {
    ws.onopen = resolve;
    ws.onerror = () => reject(new Error("Couldn't connect to Chrome"));
  });
  ws.onmessage = onMessage;
}

let nextId = 1;
const pending = new Map();
const listeners = new Set();
function onMessage({ data }) {
  const msg = JSON.parse(data);
  if (msg.id && pending.has(msg.id)) {
    const { resolve, reject } = pending.get(msg.id);
    pending.delete(msg.id);
    if (msg.error) reject(new Error(`${msg.error.message} (${msg.error.code})`));
    else resolve(msg.result);
  } else if (msg.method) {
    for (const listener of listeners) listener(msg);
  }
}
const send = (method, params = {}, sessionId) =>
  new Promise((resolve, reject) => {
    const id = nextId++;
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params, sessionId }));
  });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------------------------------------------------------------- what to look for on a page

/** Runs in the page. Returns what's wrong with it, as plain data. */
function inspectPage() {
  const describe = (el) => {
    const cls =
      typeof el.className === "string" ? el.className.split(/\s+/).slice(0, 3).join(".") : "";
    const text = (el.getAttribute("aria-label") ?? el.textContent ?? "")
      .trim()
      .replace(/\s+/g, " ");
    return `<${el.tagName.toLowerCase()}${cls ? `.${cls}` : ""}> "${text.slice(0, 40)}"`;
  };
  const visible = (el) => {
    const r = el.getBoundingClientRect();
    const s = getComputedStyle(el);
    return r.width > 0 && r.height > 0 && s.visibility !== "hidden" && s.display !== "none";
  };
  const all = [...document.querySelectorAll("body *")].filter(visible);
  const name = (el) =>
    (el.getAttribute("aria-label") ||
      el.getAttribute("aria-labelledby") ||
      el.getAttribute("title") ||
      el.textContent?.trim() ||
      el.querySelector("img[alt]:not([alt=''])")?.getAttribute("alt") ||
      el.querySelector("svg title")?.textContent ||
      "") !== "";

  // What reaches past the window's left or right edge: cut off even when the page can't scroll
  // (overflow-x: clip). Only the outermost such elements, which are the ones to fix.
  const pastEdge = all
    .filter((el) => {
      const r = el.getBoundingClientRect();
      return r.right > window.innerWidth + 1 || r.left < -1;
    })
    .filter((el, _, out) => !out.includes(el.parentElement))
    .map((el) => {
      const r = el.getBoundingClientRect();
      return `${describe(el)} spans ${Math.round(r.left)}–${Math.round(r.right)}px`;
    })
    .slice(0, 5);

  const spills = [];
  const cut = [];
  const wrapped = [];
  for (const el of all) {
    // Screen-reader-only text is 1 px wide on purpose.
    if (el.clientWidth <= 1) continue;
    const s = getComputedStyle(el);
    const text = el.childElementCount === 0 ? (el.textContent?.trim() ?? "") : "";
    // A short label, a time or a name broken onto two lines: "27h" over "42m".
    if (text && text.length <= 16 && /\s/.test(text)) {
      const range = document.createRange();
      range.selectNodeContents(el);
      const lines = new Set([...range.getClientRects()].map((r) => Math.round(r.top)));
      if (lines.size > 1) wrapped.push(describe(el));
    }
    if (el.scrollWidth <= el.clientWidth + 1) continue;
    if (s.textOverflow === "ellipsis") cut.push(describe(el));
    else if (s.overflowX === "visible" && text) {
      // Text wider than its own box is fine (axis labels do it); past its parent's edge it isn't.
      const parent = el.parentElement?.getBoundingClientRect();
      const left = el.getBoundingClientRect().left;
      if (parent && left + el.scrollWidth > parent.right + 1) spills.push(describe(el));
    }
  }
  const ids = new Map();
  for (const el of document.querySelectorAll("[id]")) ids.set(el.id, (ids.get(el.id) ?? 0) + 1);
  const labelled = (el) =>
    el.labels?.length || el.getAttribute("aria-label") || el.getAttribute("aria-labelledby");

  return {
    url: location.pathname + location.search,
    title: document.title,
    pastWindowEdge: pastEdge,
    textSpillingOut: spills.slice(0, 10),
    shortTextWrapped: wrapped.slice(0, 10),
    textCutOff: cut.slice(0, 10),
    brokenImages: [...document.images]
      .filter((i) => i.complete && i.naturalWidth === 0)
      .map((i) => (i.currentSrc || i.src).slice(0, 120))
      .slice(0, 10),
    imagesWithoutAlt: [...document.images]
      .filter((i) => !i.hasAttribute("alt"))
      .map((i) => (i.currentSrc || i.src).slice(0, 120))
      .slice(0, 10),
    controlsWithoutName: all
      .filter((el) => el.matches("button, a[href], [role=button]") && !name(el))
      .map(describe)
      .slice(0, 10),
    fieldsWithoutLabel: all
      .filter((el) => el.matches("input:not([type=hidden]), select, textarea") && !labelled(el))
      .map(describe)
      .slice(0, 10),
    duplicateIds: [...ids].filter(([, n]) => n > 1).map(([id]) => id),
  };
}

async function visit(sessionId, path, events) {
  // By request id: a redirect sends requestWillBeSent twice for one request but finishes it once.
  const inflight = new Set();
  let lastChange = Date.now();
  let loaded = false;
  const listener = (msg) => {
    if (msg.sessionId !== sessionId) return;
    const p = msg.params;
    switch (msg.method) {
      case "Network.requestWillBeSent":
        inflight.add(p.requestId);
        lastChange = Date.now();
        break;
      case "Network.loadingFinished":
      case "Network.loadingFailed":
        inflight.delete(p.requestId);
        lastChange = Date.now();
        if (
          msg.method === "Network.loadingFailed" &&
          !p.canceled &&
          p.errorText !== "net::ERR_ABORTED"
        ) {
          events.push(`request failed: ${p.errorText}`);
        }
        break;
      case "Network.responseReceived":
        if (p.response.status >= 400)
          events.push(`${p.response.status} ${p.response.url.slice(0, 160)}`);
        break;
      case "Runtime.consoleAPICalled":
        if (p.type === "error") {
          events.push(
            `console: ${p.args
              .map((a) => a.value ?? a.description ?? "")
              .join(" ")
              .slice(0, 240)}`,
          );
        }
        break;
      case "Runtime.exceptionThrown":
        events.push(
          `exception: ${(p.exceptionDetails.exception?.description ?? p.exceptionDetails.text).split("\n")[0].slice(0, 240)}`,
        );
        break;
      case "Page.loadEventFired":
        loaded = true;
        break;
    }
  };
  listeners.add(listener);
  const { errorText } = await send("Page.navigate", { url: new URL(path, base).href }, sessionId);
  if (errorText) {
    listeners.delete(listener);
    return errorText;
  }
  const deadline = Date.now() + 45_000;
  while (
    Date.now() < deadline &&
    !(loaded && inflight.size === 0 && Date.now() - lastChange > 600)
  ) {
    await sleep(100);
  }
  await sleep(400); // let client components settle after the network goes quiet
  listeners.delete(listener);
  return null;
}

// ---------------------------------------------------------------- the sweep

const report = [];
try {
  await startChrome();
  for (const theme of themes) {
    const { browserContextId } = await send("Target.createBrowserContext");
    const { targetId } = await send("Target.createTarget", {
      url: "about:blank",
      browserContextId,
    });
    const { sessionId } = await send("Target.attachToTarget", { targetId, flatten: true });
    for (const domain of ["Page", "Runtime", "Network"])
      await send(`${domain}.enable`, {}, sessionId);
    if (reducedMotion)
      await send(
        "Emulation.setEmulatedMedia",
        { features: [{ name: "prefers-reduced-motion", value: "reduce" }] },
        sessionId,
      );
    const cookie = { domain: base.hostname, path: "/" };
    await send("Network.setCookie", { ...cookie, name: "fy_theme", value: theme }, sessionId);
    if (session)
      await send(
        "Network.setCookie",
        { ...cookie, name: "fy_session", value: session, httpOnly: true },
        sessionId,
      );

    for (const width of widths) {
      await send(
        "Emulation.setDeviceMetricsOverride",
        { width, height: 900, deviceScaleFactor: 1, mobile: width < 500 },
        sessionId,
      );
      for (const path of pages) {
        const events = [];
        const failed = await visit(sessionId, path, events);
        if (failed?.includes("CONNECTION_REFUSED")) {
          throw new Error(`Can't reach ${base.origin} (${failed}). Is pnpm dev running?`);
        }
        if (failed) {
          report.push({ path, theme, width, errors: [`page didn't load: ${failed}`] });
          continue;
        }
        if (injectCss)
          await send(
            "Runtime.evaluate",
            {
              expression: `document.head.appendChild(Object.assign(document.createElement("style"), { textContent: ${JSON.stringify(injectCss)} })); new Promise((r) => requestAnimationFrame(() => r()))`,
              awaitPromise: true,
            },
            sessionId,
          );
        const { result } = await send(
          "Runtime.evaluate",
          { expression: `(${inspectPage})()`, returnByValue: true },
          sessionId,
        );
        // Can a person scroll sideways? A real trackpad swipe, not window.scrollTo, which moves
        // even a page that clips its overflow.
        await send(
          "Input.dispatchMouseEvent",
          { type: "mouseWheel", x: width / 2, y: 300, deltaX: 600, deltaY: 0 },
          sessionId,
        );
        await sleep(300);
        const swiped = await send(
          "Runtime.evaluate",
          { expression: "Math.round(window.scrollX)", returnByValue: true },
          sessionId,
        );
        await send("Runtime.evaluate", { expression: "window.scrollTo(0, 0)" }, sessionId);
        result.value.sidewaysScroll = swiped.result.value;
        const { contentSize } = await send("Page.getLayoutMetrics", {}, sessionId);
        let clip = { x: 0, y: 0, width, height: Math.min(Math.ceil(contentSize.height), 12_000) };
        if (select) {
          // The first match that's actually drawn, in page coordinates, with a little margin.
          const found = await send(
            "Runtime.evaluate",
            {
              expression: `(() => {
                const el = [...document.querySelectorAll(${JSON.stringify(select)})]
                  .find((e) => e.getClientRects().length > 0);
                if (!el) return null;
                const r = el.getBoundingClientRect();
                return { x: r.x + scrollX, y: r.y + scrollY, width: r.width, height: r.height };
              })()`,
              returnByValue: true,
            },
            sessionId,
          );
          const box = found.result.value;
          if (!box) events.push(`nothing visible matches --select ${select}`);
          else
            clip = {
              x: Math.max(0, box.x - 8),
              y: Math.max(0, box.y - 8),
              width: Math.min(width, box.width + 16),
              height: box.height + 16,
            };
        }
        const shot = await send(
          "Page.captureScreenshot",
          { format: "png", captureBeyondViewport: true, clip: { ...clip, scale: 1 } },
          sessionId,
        );
        const name = path.replace(/[^\w]+/g, "_").replace(/^_|_$/g, "") || "home";
        const file = join(out, `${name}-${theme}-${width}${injectCss ? "-css" : ""}.png`);
        writeFileSync(file, Buffer.from(shot.data, "base64"));
        report.push({ path, theme, width, screenshot: file, errors: events, ...result.value });
      }
    }
    await send("Target.disposeBrowserContext", { browserContextId });
  }
} catch (err) {
  console.error(err.message);
  process.exitCode = 2;
} finally {
  ws?.close();
  chrome?.kill();
  await sleep(300);
  rmSync(profile, { recursive: true, force: true });
}

writeFileSync(join(out, "report.json"), `${JSON.stringify(report, null, 2)}\n`);

// One line per page view; problems underneath. Text cut off with an ellipsis or a short label on
// two lines is sometimes intended, so those are listed with "(look)" for a person to judge from the
// screenshot, but not counted as problems.
const PROBLEMS = [
  "errors",
  "textSpillingOut",
  "brokenImages",
  "imagesWithoutAlt",
  "controlsWithoutName",
  "fieldsWithoutLabel",
  "duplicateIds",
];
let problemCount = 0;
for (const r of report) {
  const lines = [];
  const asked = new URL(r.path, base).pathname;
  const ended = r.url ? new URL(r.url, base).pathname : asked;
  if (ended !== asked) {
    lines.push(`ended up at ${r.url}${ended.startsWith("/login") ? " (not signed in?)" : ""}`);
  }
  if (r.sidewaysScroll) lines.push(`a swipe scrolls the page sideways by ${r.sidewaysScroll}px`);
  for (const key of PROBLEMS) for (const item of r[key] ?? []) lines.push(`${key}: ${item}`);
  problemCount += lines.length;
  for (const item of r.pastWindowEdge ?? [])
    lines.push(`(look) reaches past the window's edge: ${item}`);
  for (const item of r.shortTextWrapped ?? []) lines.push(`(look) broke onto two lines: ${item}`);
  for (const item of r.textCutOff ?? []) lines.push(`(look) cut off with an ellipsis: ${item}`);
  const counted = lines.filter((l) => !l.startsWith("(look)")).length;
  console.log(`${counted ? "✗" : lines.length ? "·" : "✓"} ${r.path} ${r.theme} ${r.width}px`);
  for (const line of lines) console.log(`    ${line}`);
}
console.log(
  `\n${report.length} page views, ${problemCount} problems. Screenshots and report.json in ${out}`,
);
if (process.exitCode !== 2) process.exitCode = problemCount ? 1 : 0;
