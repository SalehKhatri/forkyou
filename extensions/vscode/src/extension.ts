import { randomUUID } from "node:crypto";
import { ingestResultSchema, todayResponseSchema } from "@forkyou/shared";
import * as vscode from "vscode";
import { activitySink } from "./activity.js";
import { ApiClient } from "./api.js";
import { isApiKeyFormat, resolveApiUrl, webUrl } from "./config.js";
import { Credentials, keyCheckMessage } from "./credentials.js";
import { watchEditor } from "./editor.js";
import { removeLegacyKey } from "./legacy.js";
import { Presence } from "./presence.js";
import { SessionQueue } from "./queue.js";
import { dueForReminder, lossWarning } from "./reminders.js";
import { StatusBar } from "./status.js";
import { Syncer } from "./sync.js";
import { SessionTracker } from "./tracker.js";

/** Set once we've suggested adding a key, so a fresh install doesn't nag on every start. */
const SETUP_PROMPTED = "forkyou.setupPrompted";
/** The account the key is linked to, for the status bar's tooltip; cleared with the key. */
const ACCOUNT = "forkyou.account";
/** When a rejected key was last brought up, shared by every window so they don't all nag. */
const KEY_REMINDED = "forkyou.keyRemindedAt";
const SYNC_INTERVAL_MS = 60_000;
/** Today's time also refreshes after every upload; this catches midnight and other windows. */
const STATUS_INTERVAL_MS = 15 * 60_000;

/** Set by activate(): closes the open session and makes a last upload attempt. */
let shutdown: (() => Promise<void>) | undefined;

export async function activate(context: vscode.ExtensionContext): Promise<void> {
  const log = vscode.window.createOutputChannel("ForkYou", { log: true });

  const apiUrl = (): string => {
    const { url, warning } = resolveApiUrl(
      vscode.workspace.getConfiguration("forkyou").get<string>("apiUrl"),
    );
    if (warning) log.warn(warning);
    return url;
  };
  const openWeb = (path: string) =>
    vscode.env.openExternal(vscode.Uri.parse(`${webUrl(apiUrl())}${path}`));
  const api = new ApiClient({ baseUrl: apiUrl });
  const credentials = new Credentials(context.secrets);

  async function configureApiKey(): Promise<void> {
    const input = await vscode.window.showInputBox({
      title: "ForkYou: API key",
      prompt: `Create a key in Settings on ${webUrl(apiUrl())} and paste it here.`,
      placeHolder: "fy_…",
      password: true,
      ignoreFocusOut: true,
      validateInput: (value) =>
        isApiKeyFormat(value.trim()) ? undefined : "ForkYou API keys start with fy_",
    });
    if (input === undefined) return;
    const key = input.trim();

    const { result, saved } = await vscode.window.withProgress(
      { location: vscode.ProgressLocation.Notification, title: "ForkYou: checking your API key…" },
      // The account is saved before the key, whose change refreshes every window's tooltip, and
      // only for the check that's kept, so a slower, replaced one can't label the new key.
      () =>
        credentials.signIn(
          key,
          (k) => api.me(k),
          (me) => context.globalState.update(ACCOUNT, me.username),
        ),
    );
    if (result.ok) {
      if (!saved) {
        log.info("Sign-in finished after the key was cleared or replaced; not saving it");
        return;
      }
      log.info(`Signed in as @${result.data.username}`);
      vscode.window.showInformationMessage(`ForkYou: signed in as @${result.data.username}.`);
      return;
    }
    log.warn(`API key check failed (${result.failure}): ${result.message}`);
    const choice = await vscode.window.showErrorMessage(
      keyCheckMessage(result.failure, apiUrl()),
      "Try again",
      "Create a key",
    );
    if (choice === "Try again") await configureApiKey();
    if (choice === "Create a key") await openWeb("/settings");
  }

  async function clearApiKey(): Promise<void> {
    // Close the open session, go offline and upload what's queued while the key still works.
    stopTracking();
    await presence.inactive();
    await queue.flushed();
    await syncer.flush();
    await credentials.clear();
    await context.globalState.update(ACCOUNT, undefined);
    log.info("API key cleared");
    vscode.window.showInformationMessage("ForkYou: API key cleared. Tracking is off.");
  }

  const queue = new SessionQueue(context.globalStorageUri.fsPath, randomUUID(), Date.now);
  const tracker = new SessionTracker({
    now: Date.now,
    newId: randomUUID,
    onSession: (s) => {
      log.info(`Session closed: ${s.durationSeconds}s of ${s.language}`);
      queue.add(s).catch((error) => log.error(`Couldn't save a session: ${error}`));
    },
  });
  const syncer = new Syncer({
    queue,
    upload: (key, sessions) =>
      api.request("POST", "/v1/sessions", key, { sessions }, ingestResultSchema),
    getKey: () => credentials.get(),
    now: Date.now,
    log,
    onStopped: (reason) => void uploadsStopped(reason),
    onUploaded: () => void refreshStatus(),
  });
  const presence = new Presence({
    send: (key, body) => api.request("POST", "/v1/presence", key, body, null),
    getKey: () => credentials.get(),
    now: Date.now,
  });
  const activity = activitySink(tracker, presence);

  const status = new StatusBar(context.extension.id);
  status.show({ kind: "loading" });
  // While the key is rejected the status bar stays a warning, and the message comes back when you
  // return to the window, at most every few hours across all windows. Two windows hitting the
  // rejection at the same moment may both show it once: globalState reaches them a little later.
  let keyNeeded = false;
  async function refreshStatus(): Promise<void> {
    const key = await credentials.get();
    if (!key) {
      keyNeeded = false;
      return status.show({ kind: "signedOut" });
    }
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    const result = await api.request(
      "GET",
      `/v1/me/today?tz=${encodeURIComponent(tz)}`,
      key,
      undefined,
      todayResponseSchema,
    );
    if (result.ok) {
      // Working again: the next rejection is brought up at once.
      if (keyNeeded) await context.globalState.update(KEY_REMINDED, undefined);
      keyNeeded = false;
      status.show({
        kind: "today",
        seconds: result.data.seconds,
        username: context.globalState.get<string>(ACCOUNT),
      });
    } else if (result.failure === "unauthorized" || result.failure === "outdated") {
      status.show({ kind: "stopped", reason: result.failure });
      if (result.failure === "unauthorized") {
        keyNeeded = true;
        void remindKey();
      }
    }
    // Otherwise (offline, server error) keep showing the last value.
  }

  async function remindKey(): Promise<void> {
    const now = Date.now();
    // Only in the window you're in: a background one would use up the reminder unseen.
    if (!keyNeeded || !vscode.window.state.focused) return;
    // A 401 from a request sent with the old key can land after it was cleared: nothing to ask.
    if (!(await credentials.get())) {
      keyNeeded = false;
      return;
    }
    if (!dueForReminder(now, context.globalState.get<number>(KEY_REMINDED))) return;
    await context.globalState.update(KEY_REMINDED, now);
    const loss = lossWarning(queue.oldestStartedAt(), now);
    const choice = await vscode.window.showWarningMessage(
      `ForkYou: your API key was rejected, so uploads are paused. Your time is still recorded.${loss ? ` ${loss}` : ""}`,
      "Enter new key",
    );
    if (choice === "Enter new key") await configureApiKey();
  }

  async function uploadsStopped(reason: "unauthorized" | "outdated"): Promise<void> {
    status.show({ kind: "stopped", reason });
    if (reason === "unauthorized") {
      keyNeeded = true;
      await remindKey();
    } else {
      const choice = await vscode.window.showWarningMessage(
        "ForkYou: this version of the extension is no longer supported. Update it to keep uploading your time.",
        "Show extension",
      );
      if (choice === "Show extension") {
        await vscode.commands.executeCommand("extension.open", context.extension.id);
      }
    }
  }

  // Track only while signed in. Secrets are shared by all windows, so signing out anywhere stops
  // tracking everywhere.
  let watcher: vscode.Disposable | undefined;
  function stopTracking(): void {
    watcher?.dispose();
    watcher = undefined;
  }
  async function updateTracking(): Promise<void> {
    const signedIn = Boolean(await credentials.get());
    if (signedIn && !watcher) {
      watcher = watchEditor(activity);
      log.info("Tracking on");
    } else if (!signedIn) {
      if (watcher) log.info("Tracking off");
      stopTracking();
      // Reset this window's presence (nothing is sent: the key is gone), so the next sign-in
      // sends `online` at once.
      await presence.inactive();
      // Signed out, maybe to switch accounts: the next key mustn't upload this account's time.
      await queue.flushed();
      if (queue.size > 0) log.info(`Discarded ${queue.size} sessions that weren't uploaded`);
      await queue.clear();
    }
  }

  const syncTimer = setInterval(() => void syncer.tick(), SYNC_INTERVAL_MS);
  const statusTimer = setInterval(() => void refreshStatus(), STATUS_INTERVAL_MS);
  shutdown = async () => {
    stopTracking();
    await Promise.all([presence.inactive(), queue.flushed().then(() => syncer.flush())]);
  };

  context.subscriptions.push(
    log,
    context.secrets.onDidChange(async () => {
      // A new key, or none: either way the old one's reminder is over.
      keyNeeded = false;
      await context.globalState.update(KEY_REMINDED, undefined);
      await updateTracking();
      syncer.resume();
      void syncer.tick();
      void refreshStatus();
    }),
    status,
    {
      dispose: () => {
        clearInterval(syncTimer);
        clearInterval(statusTimer);
        stopTracking();
      },
    },
    vscode.window.onDidChangeWindowState((state) => {
      if (state.focused) void remindKey();
    }),
    vscode.commands.registerCommand("forkyou.configureApiKey", configureApiKey),
    vscode.commands.registerCommand("forkyou.clearApiKey", clearApiKey),
    vscode.commands.registerCommand("forkyou.openDashboard", () => openWeb("/dashboard")),
    vscode.commands.registerCommand("forkyou.showLog", () => log.show()),
  );

  await queue.refresh().catch((error) => log.error(`Couldn't read queued sessions: ${error}`));
  await updateTracking();
  void syncer.tick();
  void refreshStatus();

  if (await removeLegacyKey(context.globalState)) {
    log.info("Removed a ForkYou 1.x API key; 2.0 needs a new one");
    void promptForKey("ForkYou 2.0 needs a new API key. Your old key no longer works.");
  } else if (!(await credentials.get()) && !context.globalState.get(SETUP_PROMPTED)) {
    void promptForKey("ForkYou: add your API key to start tracking your coding time.");
  }

  async function promptForKey(message: string): Promise<void> {
    await context.globalState.update(SETUP_PROMPTED, true);
    const choice = await vscode.window.showInformationMessage(message, "Add key", "Create a key");
    if (choice === "Add key") await configureApiKey();
    if (choice === "Create a key") await openWeb("/settings");
  }
}

export async function deactivate(): Promise<void> {
  await shutdown?.();
}
