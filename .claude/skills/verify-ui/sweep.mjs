#!/usr/bin/env node
/**
 * Loads pages of the running web app in headless Chrome, in both themes and at several widths,
 * and reports what a person would notice: console errors, failed requests, broken images, the
 * page scrolling sideways, text spilling out of its box or cut off, controls without a name, text
 * below WCAG contrast, tap targets under 44 px on phones, skipped heading levels, motion under
 * reduced motion and boxes that change size between states. Saves a full-page screenshot of each
 * and a report.json. Used by the verify-ui skill. The rules are in checks.mjs.
 *
 *   node .claude/skills/verify-ui/sweep.mjs --pages /,/leaderboard --session-file <file>
 *
 * Options (all optional): --base http://localhost:3000, --pages / (comma-separated),
 * --widths 360,390,768,1280, --themes light,dark, --out <dir> (default: a temp folder),
 * --session-file <file holding an fy_session token> (or FY_SESSION in the environment),
 * --reduced-motion reduce (pages see prefers-reduced-motion: reduce),
 * --select <css selector> (screenshot only the first visible match, not the whole page),
 * --css <file> (inject this stylesheet after load: try a fix live, compare with a run without),
 * --every <px> (every <px> from 320 to 1440 instead of --widths; prints only problems, no shots),
 * --same-size '<sel>|<sel>' with --states '<click sel>|<click sel>' (click each in turn and fail if
 * a --same-size box changes width or height from the page as loaded). Each click is a person's:
 * the pointer rests on the element 300 ms first, so hover states show. After each, what animated
 * is checked against brand.md → Motion: transform, opacity, colour and clip-path only, one-offs
 * under 1 s.
 * --throttle slow (load each page over a slow network, about 400 ms and 1.6 Mbps, and fail one
 * whose layout shifts more than 0.1, Web Vitals' "good" limit: it checks shifting, not speed),
 * --frames 0,100,200,400,800 with --states, one width and one theme (after each click, screenshot
 * the window at these milliseconds of animation, played at a tenth of the speed so taking a
 * screenshot doesn't skew the early ones), --cursor on (draw the pointer in the frames).
 * Chrome comes from CHROME_PATH or the usual install locations. No dependencies: it speaks the
 * DevTools protocol over Node's built-in WebSocket (Node 22+).
 */
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  clickMotionProblems,
  composite,
  contrastRatio,
  cumulativeLayoutShift,
  durationsMs,
  elementLabel,
  headingProblems,
  isLinkInText,
  luminance,
  motionProblems,
  requiredContrast,
  sizeChanges,
  tooSmallToTap,
  widthsEvery,
} from "./checks.mjs";

const argv = process.argv.slice(2);
const args = {};
const FLAGS = [
  "base",
  "pages",
  "widths",
  "themes",
  "out",
  "session-file",
  "reduced-motion",
  "select",
  "css",
  "every",
  "same-size",
  "states",
  "throttle",
  "frames",
  "cursor",
];
for (let i = 0; i < argv.length; i += 2) {
  const flag = argv[i].replace(/^--/, "");
  const value = argv[i + 1];
  if (!argv[i].startsWith("--") || !FLAGS.includes(flag) || value === undefined) {
    console.error(`Unknown flag or missing value: ${argv[i]}. Flags: --${FLAGS.join(", --")}.`);
    process.exit(2);
  }
  args[flag] = value;
}
const base = new URL(args.base ?? "http://localhost:3000");
const pages = (args.pages ?? "/").split(",");
const every = args.every !== undefined;
const widths = every
  ? widthsEvery(Number(args.every))
  : (args.widths ?? "360,390,768,1280").split(",").map(Number);
const themes = (args.themes ?? "light,dark").split(",");
const reducedMotion = args["reduced-motion"] === "reduce";
const select = args.select;
const injectCss = args.css ? readFileSync(args.css, "utf8") : null;
const sameSize = args["same-size"]?.split("|") ?? [];
const states = args.states?.split("|") ?? [];
if (sameSize.length > 0 && states.length === 0) throw new Error("--same-size needs --states");
if (args.throttle !== undefined && args.throttle !== "slow") throw new Error("--throttle slow");
const throttle = args.throttle === "slow";
const frames = args.frames?.split(",").map(Number) ?? [];
if (frames.some((ms) => !Number.isFinite(ms) || ms < 0))
  throw new Error("--frames takes milliseconds: 0,100,200,400,800");
if (frames.length > 0 && (states.length === 0 || every || widths.length > 1 || themes.length > 1))
  throw new Error("--frames needs --states, one --widths and one --themes");
const cursor = args.cursor === "on";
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

const profile = mkdtempSync(join(tmpdir(), "forkyou-verify-ui-profile-"));
let chrome;
let ws;

/** Called inside the try, so a failure still cleans up. */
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

/** checks.mjs's rules, pasted into the page so inspectPage can call them. */
const PAGE_HELPERS = [
  luminance,
  contrastRatio,
  composite,
  requiredContrast,
  headingProblems,
  tooSmallToTap,
  isLinkInText,
  durationsMs,
  motionProblems,
  elementLabel,
].join("\n");

/**
 * Runs before any of the page's own scripts when --reduced-motion is on: notes every CSS animation
 * and transition that starts, with its length, so ones that finished before the check still count.
 */
const MOTION_RECORDER = `(() => {
${PAGE_HELPERS}
window.__sweepMotion = [];
const longest = (value) => Math.max(0, ...durationsMs(value));
const tag = (el) => elementLabel(el.tagName, el.className);
addEventListener("animationstart", (e) => window.__sweepMotion.push({ what: e.animationName + " on " + tag(e.target), ms: longest(getComputedStyle(e.target).animationDuration) }), true);
// The duration that goes with the property that started (durations repeat when the list is shorter).
const durationOf = (style, property) => {
  const properties = style.transitionProperty.split(",").map((p) => p.trim());
  const durations = durationsMs(style.transitionDuration);
  const i = Math.max(properties.indexOf(property), properties.indexOf("all"));
  return i < 0 ? longest(style.transitionDuration) : durations[i % durations.length];
};
addEventListener("transitionstart", (e) => window.__sweepMotion.push({ what: e.propertyName + " transition on " + tag(e.target), ms: durationOf(getComputedStyle(e.target), e.propertyName) }), true);
})();`;

/** Notes every layout shift from the start of the page, with what moved (--throttle). */
const SHIFT_RECORDER = `(() => {
${PAGE_HELPERS}
window.__sweepShifts = [];
new PerformanceObserver((list) => {
  for (const e of list.getEntries())
    window.__sweepShifts.push({ startTime: e.startTime, value: e.value, hadRecentInput: e.hadRecentInput,
      moved: (e.sources ?? []).filter((s) => s.node?.nodeType === 1)
        .map((s) => elementLabel(s.node.tagName, s.node.className)) });
}).observe({ type: "layout-shift", buffered: true });
})();`;

/**
 * Starts noting every animation that begins from now on, every frame, until __sweepMotionSeen()
 * is read: CSS animations, transitions and script ones alike. Those already running don't count.
 */
const START_WATCHING_MOTION = `(() => {
${PAGE_HELPERS}
const before = new Set(document.getAnimations());
const seen = new Map();
const describe = (a) => {
  const el = a.effect?.target;
  const on = el ? elementLabel(el.tagName, el.className) : "?";
  const timing = a.effect?.getComputedTiming() ?? {};
  const infinite = timing.activeDuration === Infinity;
  return {
    what: a instanceof CSSAnimation ? a.animationName + " on " + on
      : a instanceof CSSTransition ? a.transitionProperty + " transition on " + on
      : "a script animation on " + on,
    properties: a instanceof CSSTransition ? [a.transitionProperty]
      : [...new Set((a.effect?.getKeyframes() ?? []).flatMap((k) => Object.keys(k)))]
          .filter((k) => !["offset", "computedOffset", "easing", "composite"].includes(k)),
    ms: infinite ? 0 : (Number(timing.delay) || 0) + (Number(timing.activeDuration) || 0),
    infinite,
  };
};
let watching = true;
const tick = () => {
  for (const a of document.getAnimations()) if (!before.has(a) && !seen.has(a)) seen.set(a, describe(a));
  if (watching) requestAnimationFrame(tick);
};
tick();
window.__sweepMotionSeen = () => { tick(); watching = false; return [...seen.values()]; };
})()`;

/** A dot that follows the pointer and shrinks while pressed, for --frames meant for people. */
const DRAW_CURSOR = `(() => {
if (document.getElementById("sweep-cursor")) return;
const dot = Object.assign(document.createElement("div"), { id: "sweep-cursor" });
dot.style.cssText = "position:fixed;left:-20px;top:-20px;width:16px;height:16px;margin:-8px 0 0 -8px;" +
  "border-radius:50%;background:rgb(0 0 0/.55);border:2px solid #fff;pointer-events:none;z-index:2147483647";
document.documentElement.append(dot);
addEventListener("mousemove", (e) => { dot.style.left = e.clientX + "px"; dot.style.top = e.clientY + "px"; }, true);
addEventListener("mousedown", () => { dot.style.scale = "0.7"; }, true);
addEventListener("mouseup", () => { dot.style.scale = ""; }, true);
})()`;

/** Runs in the page, after PAGE_HELPERS. Returns what's wrong with it, as plain data. */
function inspectPage({ mobile, reducedMotion }) {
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
  // Inside a box that scrolls sideways (a wide chart), reaching past the edge is the design.
  const scrolls = (el) => {
    for (let n = el.parentElement; n; n = n.parentElement)
      if (/auto|scroll/.test(getComputedStyle(n).overflowX)) return true;
    return false;
  };
  const pastEdge = all
    .filter((el) => {
      const r = el.getBoundingClientRect();
      return (r.right > window.innerWidth + 1 || r.left < -1) && !scrolls(el);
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
      // The text's own extent, not scrollWidth, which an enlarged ::after hit area also widens.
      const parent = el.parentElement?.getBoundingClientRect();
      const range = document.createRange();
      range.selectNodeContents(el);
      if (parent && range.getBoundingClientRect().right > parent.right + 1)
        spills.push(describe(el));
    }
  }
  // Contrast. Any CSS colour (Tailwind's are oklch) becomes sRGB by drawing it on a 1 px canvas.
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 1;
  const paint = canvas.getContext("2d", { willReadFrequently: true });
  const rgba = (css) => {
    paint.clearRect(0, 0, 1, 1);
    paint.fillStyle = "#000";
    paint.fillStyle = css;
    paint.fillRect(0, 0, 1, 1);
    const [r, g, b, a] = paint.getImageData(0, 0, 1, 1).data;
    return { r, g, b, a: a / 255 };
  };
  // What the text is drawn on: the nearest solid background. Behind a gradient, an image or a
  // see-through layer the script can't know the colour, so a person looks instead.
  const background = (el) => {
    for (let n = el; n; n = n.parentElement) {
      const s = getComputedStyle(n);
      if (Number.parseFloat(s.opacity) < 1) return { look: "a see-through layer" };
      if (s.backgroundImage !== "none") return { look: "a gradient or image" };
      const c = rgba(s.backgroundColor);
      if (c.a === 0) continue;
      if (c.a < 1) return { look: "a see-through background" };
      return { color: c };
    }
    return { color: { r: 255, g: 255, b: 255, a: 1 } };
  };
  const lowContrast = new Set();
  const contrastToCheck = new Set();
  for (const el of all) {
    // Inline boxes have no clientWidth, so the size comes from the rect. Decorative text hidden
    // from screen readers (an editor demo's line numbers) is exempt, as WCAG exempts decoration.
    const box = el.getBoundingClientRect();
    if (box.width <= 1 || box.height <= 1) continue;
    if (el.closest("svg, [aria-hidden=true]") || el.matches(":disabled")) continue;
    if (![...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) continue;
    const s = getComputedStyle(el);
    const bg = background(el);
    if (bg.look) {
      contrastToCheck.add(`${describe(el)} on ${bg.look}`);
      continue;
    }
    let fg = rgba(s.color);
    if (fg.a === 0) continue; // invisible on purpose, like an editor's input layer over its text
    if (fg.a < 1) fg = composite(fg, bg.color);
    const ratio = contrastRatio(fg, bg.color);
    const need = requiredContrast(Number.parseFloat(s.fontSize), Number(s.fontWeight));
    if (ratio < need) lowContrast.add(`${describe(el)} ${ratio.toFixed(2)}:1, needs ${need}:1`);
  }

  // The area a tap lands on: the element's box, or a bigger absolutely placed ::before/::after
  // (a whole board row is its name link's ::after). Insets must be px; others are ignored.
  const hitArea = (el) => {
    const own = el.getBoundingClientRect();
    let best = { width: own.width, height: own.height };
    for (const pseudo of ["::before", "::after"]) {
      const ps = getComputedStyle(el, pseudo);
      if (ps.content === "none" || ps.position !== "absolute") continue;
      let holder = el;
      while (holder.parentElement && getComputedStyle(holder).position === "static")
        holder = holder.parentElement;
      const cb = holder.getBoundingClientRect();
      const inset = ["top", "right", "bottom", "left"].map((side) => ps[side]);
      if (!inset.every((v) => v.endsWith("px"))) continue;
      const [top, right, bottom, left] = inset.map(Number.parseFloat);
      const width = cb.width - left - right;
      const height = cb.height - top - bottom;
      if (width * height > best.width * best.height) best = { width, height };
    }
    return best;
  };

  // Tap targets, on phones only. A checkbox or radio is tapped through its label.
  const smallTapTargets = [];
  if (mobile) {
    const controls =
      "a[href], button, input:not([type=hidden]), select, textarea, summary, [role=button], " +
      "[role=link], [role=tab], [role=menuitem], [role=switch], [role=checkbox], [role=radio]";
    for (const el of all) {
      if (!el.matches(controls)) continue;
      const target =
        el.matches("input[type=checkbox], input[type=radio]") && el.labels?.[0] ? el.labels[0] : el;
      const r = hitArea(target);
      if (r.width <= 1 || r.height <= 1) continue; // visually hidden; its label is checked instead
      const link = {
        tag: el.tagName.toLowerCase(),
        display: getComputedStyle(el).display,
        ownText: el.textContent ?? "",
        parentText: el.parentElement?.textContent ?? "",
      };
      if (isLinkInText(link)) continue;
      // A dense grid of like cells (the heatmap's hours) marks itself: WCAG's spacing exception
      // covers it, and its own code says why it can't be 44 px.
      if (el.closest("[data-tap-grid]")) continue;
      if (tooSmallToTap(r.width, r.height))
        smallTapTargets.push(`${describe(el)} ${Math.round(r.width)}×${Math.round(r.height)}px`);
    }
  }

  const headingLevels = all
    .filter((el) => el.matches("h1, h2, h3, h4, h5, h6, [role=heading]"))
    .map((el) =>
      Number(el.getAttribute("aria-level") ?? (/^H\d$/.test(el.tagName) ? el.tagName[1] : 2)),
    );

  // Under reduced motion: what the recorder saw start, and whatever is running now (CSS that
  // hasn't fired its start event yet, and animations started from scripts).
  const running = (a) => {
    const el = a.effect?.target;
    const on = el ? elementLabel(el.tagName, el.className) : "?";
    if (a instanceof CSSAnimation) return `${a.animationName} on ${on}`;
    if (a instanceof CSSTransition) return `${a.transitionProperty} transition on ${on}`;
    return `a script animation on ${on}`;
  };
  const motion = reducedMotion
    ? motionProblems([
        ...(window.__sweepMotion ?? []),
        ...document.getAnimations().map((a) => ({
          what: running(a),
          ms: Number(a.effect?.getComputedTiming().duration) || 0,
        })),
      ])
    : [];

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
    lowContrast: [...lowContrast].slice(0, 10),
    contrastToCheck: [...contrastToCheck].slice(0, 10),
    smallTapTargets: smallTapTargets.slice(0, 10),
    headingOrder: headingProblems(headingLevels),
    motion: [...new Set(motion)].slice(0, 10),
  };
}

/**
 * Follows one page's network, console and errors into `events`. `quiet()` waits until no request
 * has been in flight for 600 ms. A live event stream (EventSource) stays open on purpose and
 * doesn't count.
 */
function watch(sessionId, events) {
  // By request id: a redirect sends requestWillBeSent twice for one request but finishes it once.
  const inflight = new Set();
  let lastChange = Date.now();
  const state = { loaded: false };
  const listener = (msg) => {
    if (msg.sessionId !== sessionId) return;
    const p = msg.params;
    switch (msg.method) {
      case "Network.requestWillBeSent":
        if (p.type === "EventSource") break;
        inflight.add(p.requestId);
        lastChange = Date.now();
        break;
      case "Network.loadingFinished":
      case "Network.loadingFailed":
        if (!inflight.delete(p.requestId)) break;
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
        state.loaded = true;
        break;
    }
  };
  listeners.add(listener);
  const until = async (done, ms) => {
    const deadline = Date.now() + ms;
    while (Date.now() < deadline && !done()) await sleep(100);
    return done();
  };
  return {
    loaded: (ms) => until(() => state.loaded, ms),
    quiet: (ms) => until(() => inflight.size === 0 && Date.now() - lastChange > 600, ms),
    /** Starts the quiet period now, so `quiet()` after a click waits at least 600 ms. */
    touch: () => {
      lastChange = Date.now();
    },
    stop: () => listeners.delete(listener),
  };
}

const evaluate = async (sessionId, expression) =>
  (
    await send(
      "Runtime.evaluate",
      { expression, returnByValue: true, awaitPromise: true },
      sessionId,
    )
  ).result.value;

/**
 * Opens `path` and waits until the page says it's ready: `data-ready` on <html>, set once React
 * has hydrated and live parts have their first data (apps/web/src/lib/page-ready.ts). Pages
 * without it get the network going quiet instead, and a note. Returns a load error, or null.
 */
async function visit(sessionId, path, watcher, notes) {
  const { errorText } = await send("Page.navigate", { url: new URL(path, base).href }, sessionId);
  if (errorText) return errorText;
  await watcher.loaded(45_000);
  const deadline = Date.now() + 10_000;
  let ready = false;
  while (!ready && Date.now() < deadline) {
    ready = await evaluate(sessionId, "document.documentElement.dataset.ready === 'true'");
    if (!ready) await sleep(100);
  }
  if (!ready) {
    notes.push("no data-ready after 10 s; waited for the network to go quiet instead");
    await watcher.quiet(30_000);
  }
  await sleep(200); // a frame or two for what the last data changed to paint
  return null;
}

/** The sizes of each selector's visible matches, rounded to 0.1 px. */
const measure = (sessionId, selectors) =>
  evaluate(
    sessionId,
    `Object.fromEntries(${JSON.stringify(selectors)}.map((sel) => [sel, [...document.querySelectorAll(sel)]
      .filter((e) => e.getClientRects().length > 0)
      .map((e) => { const r = e.getBoundingClientRect();
        const heading = e.querySelector("h1, h2, h3, h4, h5, h6")?.textContent?.trim();
        return { name: heading || e.getAttribute("aria-label") || undefined,
          width: Math.round(r.width * 10) / 10, height: Math.round(r.height * 10) / 10 }; })]))`,
  );

const FRAME_SLOWDOWN = 0.1;

/**
 * Clicks each --states selector in turn, as a person would, and lists every --same-size box whose
 * size differs from the page as it loaded (the bug in #173: a card that grew when the range
 * changed) and whatever animated against brand.md. With --frames, screenshots after each click.
 */
async function checkStates(sessionId, watcher, shotName, notes) {
  const sizeChanged = [];
  const motionAfterClick = [];
  const frameFiles = [];
  const animated = [];
  const before = await measure(sessionId, sameSize);
  if (cursor) await evaluate(sessionId, DRAW_CURSOR);
  for (const [i, state] of states.entries()) {
    const at = await evaluate(
      sessionId,
      `(() => { const el = [...document.querySelectorAll(${JSON.stringify(state)})]
        .find((e) => e.getClientRects().length > 0);
        if (!el) return null;
        el.scrollIntoView({ block: "center" });
        const r = el.getBoundingClientRect();
        return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`,
    );
    if (!at) {
      sizeChanged.push(`nothing visible matches --states ${state}`);
      continue;
    }
    await send("Input.dispatchMouseEvent", { type: "mouseMoved", ...at }, sessionId);
    await sleep(300);
    await evaluate(sessionId, START_WATCHING_MOTION);
    if (frames.length > 0)
      await send("Animation.setPlaybackRate", { playbackRate: FRAME_SLOWDOWN }, sessionId);
    watcher.touch();
    // A real press and release at the element's centre: some controls (Radix tabs) act on
    // mousedown, which el.click() never sends.
    for (const type of ["mousePressed", "mouseReleased"])
      await send(
        "Input.dispatchMouseEvent",
        { type, ...at, button: "left", clickCount: 1 },
        sessionId,
      );
    const clicked = Date.now();
    for (const ms of frames) {
      await sleep(Math.max(0, clicked + ms / FRAME_SLOWDOWN - Date.now()));
      const shot = await send("Page.captureScreenshot", { format: "png" }, sessionId);
      const file = join(out, `${shotName}-click${i + 1}-${ms}ms.png`);
      writeFileSync(file, Buffer.from(shot.data, "base64"));
      frameFiles.push(file);
    }
    if (frames.length > 0) await send("Animation.setPlaybackRate", { playbackRate: 1 }, sessionId);
    await watcher.quiet(10_000);
    await sleep(400);
    sizeChanged.push(...sizeChanges(state, before, await measure(sessionId, sameSize)));
    // A click that loaded a new page took the watcher with it.
    const seen = await evaluate(sessionId, "window.__sweepMotionSeen?.() ?? null");
    if (!seen) {
      notes.push(`after ${state}: a new page loaded, so its motion wasn't checked`);
      continue;
    }
    motionAfterClick.push(...clickMotionProblems(seen).map((p) => `after ${state}: ${p}`));
    animated.push({ after: state, seen });
  }
  if (cursor) await evaluate(sessionId, 'document.getElementById("sweep-cursor")?.remove()');
  return { sizeChanged, motionAfterClick, animated, frames: frameFiles };
}

/** The page's layout shift on a slow network; a problem when it's over Web Vitals' 0.1. */
async function layoutShift(sessionId) {
  const shifts = await evaluate(sessionId, "window.__sweepShifts ?? []");
  const score = Math.round(cumulativeLayoutShift(shifts) * 1000) / 1000;
  if (score <= 0.1) return { layoutShiftScore: score, layoutShift: [] };
  const moved = [...new Set(shifts.filter((s) => !s.hadRecentInput).flatMap((s) => s.moved))];
  const problem = `${score} on a slow network (over 0.1); moved: ${moved.slice(0, 3).join(", ")}`;
  return { layoutShiftScore: score, layoutShift: [problem] };
}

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
    for (const domain of ["Page", "Runtime", "Network", ...(frames.length ? ["Animation"] : [])])
      await send(`${domain}.enable`, {}, sessionId);
    if (throttle) {
      await send(
        "Network.emulateNetworkConditions",
        { offline: false, latency: 400, downloadThroughput: 200_000, uploadThroughput: 94_000 },
        sessionId,
      );
      await send("Page.addScriptToEvaluateOnNewDocument", { source: SHIFT_RECORDER }, sessionId);
    }
    if (reducedMotion) {
      await send(
        "Emulation.setEmulatedMedia",
        { features: [{ name: "prefers-reduced-motion", value: "reduce" }] },
        sessionId,
      );
      await send("Page.addScriptToEvaluateOnNewDocument", { source: MOTION_RECORDER }, sessionId);
    }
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
        const notes = [];
        const watcher = watch(sessionId, events);
        const failed = await visit(sessionId, path, watcher, notes);
        if (failed) watcher.stop();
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
          {
            expression: `(() => { ${PAGE_HELPERS}\n return (${inspectPage})(${JSON.stringify({
              mobile: width < 500,
              reducedMotion,
            })}); })()`,
            returnByValue: true,
          },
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
        result.value.notes = notes;
        if (throttle) Object.assign(result.value, await layoutShift(sessionId));
        const name = path.replace(/[^\w]+/g, "_").replace(/^_|_$/g, "") || "home";
        if (states.length > 0)
          Object.assign(
            result.value,
            await checkStates(sessionId, watcher, `${name}-${theme}-${width}`, notes),
          );
        watcher.stop();
        if (every) {
          report.push({ path, theme, width, errors: events, ...result.value });
          continue;
        }
        // The states may have scrolled; the screenshot starts from the top.
        if (states.length > 0)
          await send("Runtime.evaluate", { expression: "window.scrollTo(0, 0)" }, sessionId);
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
  "lowContrast",
  "smallTapTargets",
  "headingOrder",
  "motion",
  "sizeChanged",
  "motionAfterClick",
  "layoutShift",
];
/** Every line to print for one page view; problems first, then `(look)` lines. */
function linesFor(r) {
  const lines = [];
  const asked = new URL(r.path, base).pathname;
  const ended = r.url ? new URL(r.url, base).pathname : asked;
  if (ended !== asked) {
    lines.push(`ended up at ${r.url}${ended.startsWith("/login") ? " (not signed in?)" : ""}`);
  }
  if (r.sidewaysScroll) lines.push(`a swipe scrolls the page sideways by ${r.sidewaysScroll}px`);
  for (const key of PROBLEMS) for (const item of r[key] ?? []) lines.push(`${key}: ${item}`);
  for (const item of r.pastWindowEdge ?? [])
    lines.push(`(look) reaches past the window's edge: ${item}`);
  for (const item of r.shortTextWrapped ?? []) lines.push(`(look) broke onto two lines: ${item}`);
  for (const item of r.textCutOff ?? []) lines.push(`(look) cut off with an ellipsis: ${item}`);
  for (const item of r.contrastToCheck ?? []) lines.push(`(look) contrast unknown: ${item}`);
  for (const item of r.notes ?? []) lines.push(`(look) ${item}`);
  return lines;
}
const isProblem = (line) => !line.startsWith("(look)");

let problemCount = 0;
if (!every) {
  for (const r of report) {
    const lines = linesFor(r);
    const counted = lines.filter(isProblem).length;
    problemCount += counted;
    console.log(`${counted ? "✗" : lines.length ? "·" : "✓"} ${r.path} ${r.theme} ${r.width}px`);
    for (const line of lines) console.log(`    ${line}`);
  }
} else {
  // Dozens of widths: problems only, and one found at every width (sizes aside) is printed once,
  // so the width-specific ones stand out.
  const shape = (line) => line.replace(/-?\d+(\.\d+)?/g, "#");
  for (const path of pages)
    for (const theme of themes) {
      const views = report
        .filter((r) => r.path === path && r.theme === theme)
        .map((r) => ({ width: r.width, lines: linesFor(r).filter(isProblem) }));
      const shapes = views.map((v) => new Set(v.lines.map(shape)));
      const everywhere = new Set(shapes[0] ?? []);
      for (const seen of shapes.slice(1))
        for (const line of everywhere) if (!seen.has(line)) everywhere.delete(line);
      const first = views[0]?.lines.filter((l) => everywhere.has(shape(l))) ?? [];
      if (first.length) console.log(`✗ ${path} ${theme}, at every width:`);
      for (const line of first) console.log(`    ${line}`);
      for (const v of views) {
        problemCount += v.lines.length;
        const own = v.lines.filter((l) => !everywhere.has(shape(l)));
        if (!own.length) continue;
        console.log(`✗ ${path} ${theme} ${v.width}px`);
        for (const line of own) console.log(`    ${line}`);
      }
    }
}
console.log(
  `\n${report.length} page views, ${problemCount} problems. ${every ? "" : "Screenshots and "}report.json in ${out}`,
);
if (process.exitCode !== 2) process.exitCode = problemCount ? 1 : 0;
