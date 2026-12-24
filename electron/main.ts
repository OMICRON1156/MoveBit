import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { app, ipcMain, nativeTheme, net, Notification, powerMonitor, protocol, session, shell } from 'electron';
import { ConfigStore } from './configStore';
import {
  ProtocolActionDeduplicator,
  buildActionProtocolUrl,
  buildWindowsToastXml,
  parseProtocolAction,
  type ToastActionItem
} from './notificationProtocol';
import { createPlatformAdapter, resolveAppDataDir } from './platform';
import type { PlatformAdapter } from './platform/types';
import { BreakScheduler, formatDateKey } from './scheduler';
import { TrayManager } from './trayManager';
import { UpdateChecker, isAllowedExternalUrl } from './updateChecker';
import { WindowManager } from './windowManager';
import {
  GITHUB_REPO_URL,
  type ExerciseTier,
  type HistoryRecord,
  type SessionStatus,
  type SettingsConfig
} from './sharedTypes';

// Ensure Web Audio chimes play immediately even in auto-triggered or HUD-only windows
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
// Keep MoveBit's background & foreground memory lean: 100% offline assets + lightweight GPU backend
app.commandLine.appendSwitch('disable-http-cache');
app.commandLine.appendSwitch('disk-cache-size', '1');
app.commandLine.appendSwitch('media-cache-size', '1');
if (process.platform === 'win32') {
  app.commandLine.appendSwitch('disable-features', 'SkiaGraphite,Vulkan');
  app.commandLine.appendSwitch('use-angle', 'd3d11');
}
app.commandLine.appendSwitch('gpu-program-cache-size-kb', '0');
app.commandLine.appendSwitch('disable-gpu-shader-disk-cache');
app.commandLine.appendSwitch('js-flags', '--max-old-space-size=128');

// Register custom privileged scheme for 100% offline MediaPipe WASM & .task model loading
protocol.registerSchemesAsPrivileged([
  {
    scheme: 'movebit-asset',
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      corsEnabled: true,
      stream: true
    }
  }
]);

// Single-instance lock so double-clicking shortcut always restores existing instance
const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
}

const APP_USER_MODEL_ID = 'com.movebit.desktop';
const APP_DISPLAY_NAME = '动弹动弹';

let configStore: ConfigStore;
let platform: PlatformAdapter;
let windowManager: WindowManager;
let trayManager: TrayManager;
let scheduler: BreakScheduler;
let updateChecker: UpdateChecker;
let tickInterval: NodeJS.Timeout | null = null;
let pendingOverlayTimer: NodeJS.Timeout | null = null;
let passiveToastTimer: NodeJS.Timeout | null = null;
let externalIconPngPath = '';
let externalIconIcoPath = '';
let notificationRegistered = false;
const activeNotifications = new Set<Notification>();
const protocolDeduper = new ProtocolActionDeduplicator();
let reminderSeq = 0;

function nextReminderId(): string {
  reminderSeq += 1;
  return `${Date.now().toString(36)}-${reminderSeq}`;
}

function resolveDataDir(): string {
  return resolveAppDataDir({
    platform: process.platform,
    isPackaged: app.isPackaged,
    execDir: path.dirname(process.execPath),
    workspaceDir: path.resolve(__dirname, '..'),
    userDataDir: app.getPath('userData')
  });
}

function resolveIconsDir(): string {
  return path.join(path.resolve(__dirname, '..'), 'assets', 'icons');
}

function resolveExternalIcons(dataDir: string): {
  dir: string;
  png: string;
  ico: string;
  trayActive: string;
  trayPaused: string;
} {
  // Windows Shell / Action Center / multi-DPI Tray require unpacked files outside app.asar
  const buildResult = (dir: string) => {
    const activeIco = path.join(dir, 'tray-active.ico');
    const pausedIco = path.join(dir, 'tray-paused.ico');
    const preferIco = process.platform === 'win32';
    return {
      dir,
      png: path.join(dir, 'app.png'),
      ico: path.join(dir, 'app.ico'),
      trayActive: preferIco && fs.existsSync(activeIco) ? activeIco : path.join(dir, 'tray-active.png'),
      trayPaused: preferIco && fs.existsSync(pausedIco) ? pausedIco : path.join(dir, 'tray-paused.png')
    };
  };

  if (app.isPackaged) {
    const resIcons = path.join(process.resourcesPath, 'icons');
    if (fs.existsSync(path.join(resIcons, 'app.png')) && fs.existsSync(path.join(resIcons, 'app.ico'))) {
      return buildResult(resIcons);
    }
  }
  const srcDir = resolveIconsDir();
  if (!app.isPackaged && fs.existsSync(path.join(srcDir, 'app.png')) && fs.existsSync(path.join(srcDir, 'app.ico'))) {
    return buildResult(srcDir);
  }
  const outDir = path.join(dataDir, 'icons');
  try {
    fs.mkdirSync(outDir, { recursive: true });
    for (const file of [
      'app.png',
      'app.ico',
      'tray-active.ico',
      'tray-paused.ico',
      'tray-active.png',
      'tray-active@2x.png',
      'tray-paused.png',
      'tray-paused@2x.png'
    ]) {
      const src = path.join(srcDir, file);
      const dst = path.join(outDir, file);
      if (fs.existsSync(src)) {
        const srcBuf = fs.readFileSync(src);
        const needWrite = !fs.existsSync(dst) || fs.statSync(dst).size !== srcBuf.length;
        if (needWrite) fs.writeFileSync(dst, srcBuf);
      }
    }
    return buildResult(outDir);
  } catch {
    return buildResult(srcDir);
  }
}

function clearPendingReminderTimers(): void {
  if (pendingOverlayTimer) {
    clearTimeout(pendingOverlayTimer);
    pendingOverlayTimer = null;
  }
  if (passiveToastTimer) {
    clearTimeout(passiveToastTimer);
    passiveToastTimer = null;
  }
}

function toFileUri(filePath: string): string {
  return `file:///${encodeURI(filePath.replace(/\\/g, '/'))}`;
}

function makeRecord(partial: Omit<HistoryRecord, 'id' | 'timestamp' | 'dateKey' | 'timeLabel'>): HistoryRecord {
  const now = new Date();
  return {
    ...partial,
    id: `${now.getTime()}-${Math.random().toString(36).slice(2, 7)}`,
    timestamp: now.getTime(),
    dateKey: formatDateKey(now),
    timeLabel: `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`
  };
}

function logReminderEvent(tier: ExerciseTier, status: Extract<SessionStatus, 'snoozed' | 'skipped'>, detail: string): void {
  configStore.appendHistory(
    makeRecord({
      tier,
      status,
      title: tier === 'macro' ? '站立锻炼提醒' : '轻放松提醒',
      detail,
      durationSec: 0,
      completedReps: 0,
      estimatedKcal: 0,
      bodyParts: {}
    })
  );
}

function launchWorkoutOverlay(tier: ExerciseTier, customExerciseIds?: string[], autoStarted = false): void {
  clearPendingReminderTimers();
  windowManager.closePreAlert();
  scheduler.setInSession(true);
  if (configStore?.getSettings().cameraEnabled !== false) {
    void platform?.ensureCameraPermission();
  }
  windowManager.showOverlay({
    tier,
    customExerciseIds,
    snoozeStreak: scheduler.getSnapshot().snoozeStreak,
    autoStarted
  });
}

interface NativeToastOptions {
  title: string;
  body: string;
  launchUrl?: string;
  actions?: ToastActionItem[];
  onClick?: () => void;
}

function trackNotification(n: Notification): void {
  activeNotifications.add(n);
  const cleanup = () => {
    activeNotifications.delete(n);
  };
  n.once('close', cleanup);
  n.once('failed', cleanup);
  setTimeout(cleanup, 90_000).unref?.();
}

function sendNativeToast(opts: NativeToastOptions): boolean {
  if (!Notification.isSupported()) return false;
  const soundEnabled = configStore ? configStore.getSettings().soundEnabled : true;
  const iconPng = externalIconPngPath || path.join(resolveIconsDir(), 'app.png');

  const canUseProtocolXml =
    process.platform === 'win32' &&
    Boolean(opts.launchUrl || (opts.actions && opts.actions.length > 0)) &&
    app.isPackaged &&
    app.isDefaultProtocolClient('movebit');

  if (canUseProtocolXml) {
    try {
      const toastXml = buildWindowsToastXml({
        title: opts.title,
        body: opts.body,
        iconFileUri: fs.existsSync(iconPng) ? toFileUri(iconPng) : undefined,
        launchUrl: opts.launchUrl,
        actions: opts.actions,
        silent: !soundEnabled
      });

      // CRITICAL: Do NOT attach n.on('click') when using Windows toastXml with protocol actions.
      // Electron's Windows Notification emits 'click' for ANY toast activation (including clicking
      // the "稍后 10 分钟" action button), which would hijack snooze clicks into launching workouts.
      // All body & button clicks route cleanly and exclusively via movebit:// protocol activation.
      const n = new Notification({ toastXml });
      trackNotification(n);
      n.show();
      return true;
    } catch (err) {
      console.warn('[main] Native toastXml fallback triggered:', (err as Error).message);
    }
  }

  try {
    const macActions =
      process.platform === 'darwin' && opts.actions && opts.actions.length > 0
        ? opts.actions.map((a) => ({ type: 'button' as const, text: a.label }))
        : undefined;
    const n = new Notification({
      title: opts.title,
      body: opts.body,
      icon: fs.existsSync(iconPng) ? iconPng : undefined,
      silent: !soundEnabled,
      ...(macActions ? { actions: macActions } : {})
    });
    if (opts.onClick) n.on('click', opts.onClick);
    if (macActions && opts.actions) {
      const actionList = opts.actions;
      n.on('action', (_event, index) => {
        const picked = actionList[index];
        if (picked?.protocolUrl) {
          handleProtocolArgs([picked.protocolUrl]);
        }
      });
    }
    trackNotification(n);
    n.show();
    return true;
  } catch (err) {
    console.warn('[main] Native notification failed:', (err as Error).message);
    return false;
  }
}

function triggerBreakReminder(tier: ExerciseTier, snoozeStreak: number): void {
  clearPendingReminderTimers();
  const settings = configStore.getSettings();
  const mins = tier === 'macro' ? settings.macroDuration : settings.microDuration;
  const snoozeMin = settings.defaultSnooze;

  if (settings.nativeNotificationsEnabled && settings.reminderDelivery !== 'card-then-overlay') {
    const isAutoOverlay = settings.reminderDelivery === 'native-then-overlay';
    const shouldNudge = settings.nudgeAfterSnoozes > 0 && snoozeStreak >= settings.nudgeAfterSnoozes;
    const title = tier === 'macro' ? `该站立锻炼了（${mins} 分钟）` : `该轻放松了（${mins} 分钟）`;
    const body = isAutoOverlay
      ? shouldNudge
        ? `已连续推迟 ${snoozeStreak} 次，10 秒后自动进入运动引导，活动片刻缓解疲劳。`
        : '10 秒后自动进入运动引导，可直接开始或推迟。'
      : shouldNudge
        ? `已连续推迟 ${snoozeStreak} 次，点击开始片刻活动，缓解肩颈疲劳。`
        : '工作辛苦了，点击开始本次活动，或选择稍后提醒。';

    const rid = nextReminderId();
    protocolDeduper.markReminderIssued(rid);
    const startUrl = buildActionProtocolUrl('start', { tier, rid });
    const snoozeUrl = buildActionProtocolUrl('snooze', { tier, min: snoozeMin, rid });

    const shown = sendNativeToast({
      title,
      body,
      launchUrl: startUrl,
      actions: [
        { label: '立刻开始', protocolUrl: startUrl },
        { label: `稍后 ${snoozeMin} 分钟`, protocolUrl: snoozeUrl }
      ],
      onClick: () => {
        if (protocolDeduper.claim(rid)) {
          launchWorkoutOverlay(tier);
        }
      }
    });

    if (shown) {
      if (isAutoOverlay) {
        pendingOverlayTimer = setTimeout(() => {
          pendingOverlayTimer = null;
          launchWorkoutOverlay(tier, undefined, true);
        }, 10000);
      } else {
        // Native-only mode: release session lock if user ignores notification after 60s
        passiveToastTimer = setTimeout(() => {
          passiveToastTimer = null;
          scheduler.completeSession(tier, false);
        }, 60000);
      }
      return;
    }
  }

  // Fallback or card-then-overlay mode: show non-focus-stealing bottom-right pre-alert card
  windowManager.showPreAlert(tier, snoozeStreak);
}

function handleProtocolArgs(argv: string[]): boolean {
  if (!scheduler || !windowManager || !configStore) return false;
  const action = parseProtocolAction(argv);
  if (!action) return false;
  if (action.cmd === 'open') {
    windowManager.showMainWindow('dashboard');
    return true;
  }
  if (!protocolDeduper.claim(action.rid)) {
    return true;
  }
  if (action.cmd === 'start') {
    launchWorkoutOverlay(action.tier);
    return true;
  }
  if (action.cmd === 'snooze') {
    clearPendingReminderTimers();
    windowManager.closePreAlert();
    windowManager.closeOverlay();
    const mins = action.minutes || configStore.getSettings().defaultSnooze;
    scheduler.snooze(action.tier, mins);
    logReminderEvent(action.tier, 'snoozed', `已推迟 ${mins} 分钟`);
    return true;
  }
  return false;
}

function registerIpc(): void {
  ipcMain.handle('app:bootstrap', () => ({
    appearance: configStore.getAppearance(),
    appearancePath: configStore.appearancePath,
    dataDir: configStore.dataDir,
    settings: configStore.getSettings(),
    history: configStore.getHistory(),
    scheduler: scheduler.getSnapshot(),
    shouldUseDarkColors: nativeTheme.shouldUseDarkColors,
    systemAccentHex: platform.getSystemAccentHex(),
    platform: process.platform,
    arch: process.arch,
    appVersion: app.getVersion(),
    repoUrl: GITHUB_REPO_URL
  }));

  ipcMain.handle('app:check-update', (_e, opts?: { force?: boolean }) => {
    return updateChecker.check(Boolean(opts?.force));
  });

  ipcMain.handle('app:open-external', async (_e, url: string) => {
    if (!isAllowedExternalUrl(url)) return false;
    await shell.openExternal(url.trim());
    return true;
  });

  ipcMain.handle('settings:update', (_e, patch: Partial<SettingsConfig>) => {
    const updated = configStore.updateSettings(patch);
    if (typeof patch.autoStart === 'boolean') {
      platform.setAutoStart(patch.autoStart);
    }
    scheduler.updateSettings(updated);
    return updated;
  });

  ipcMain.handle('appearance:save', (_e, next) => {
    const saved = configStore.saveAppearance(next);
    windowManager.syncThemeAcrossWindows();
    return saved;
  });

  ipcMain.handle('appearance:reset', () => {
    const reset = configStore.resetAppearance();
    windowManager.syncThemeAcrossWindows();
    return reset;
  });

  ipcMain.handle('appearance:open-file', async () => {
    await shell.openPath(configStore.appearancePath);
    return true;
  });

  ipcMain.handle('app:open-data-folder', async () => {
    await shell.openPath(configStore.dataDir);
    return true;
  });

  ipcMain.handle('history:list', () => configStore.getHistory());
  ipcMain.handle('history:clear', () => configStore.clearHistory());

  ipcMain.handle('workout:start', (_e, req: { tier: ExerciseTier; customExerciseIds?: string[] }) => {
    launchWorkoutOverlay(req.tier, req.customExerciseIds, false);
    return true;
  });

  ipcMain.handle('prealert:preview', (_e, tier: ExerciseTier) => {
    scheduler.setInSession(true);
    triggerBreakReminder(tier || 'micro', scheduler.getSnapshot().snoozeStreak);
    return true;
  });

  ipcMain.handle('prealert:payload', () => windowManager.currentPreAlertPayload);

  ipcMain.handle('prealert:start-now', () => {
    clearPendingReminderTimers();
    const payload = windowManager.currentPreAlertPayload;
    windowManager.showOverlay({
      tier: payload?.tier || 'micro',
      snoozeStreak: payload?.snoozeStreak || 0,
      autoStarted: true
    });
    return true;
  });

  ipcMain.handle('prealert:snooze', (_e, minutes?: number) => {
    clearPendingReminderTimers();
    const tier: ExerciseTier = windowManager.currentPreAlertPayload?.tier || 'micro';
    const mins = minutes || configStore.getSettings().defaultSnooze;
    windowManager.closePreAlert();
    scheduler.snooze(tier, mins);
    logReminderEvent(tier, 'snoozed', `已推迟 ${mins} 分钟`);
    return true;
  });

  ipcMain.handle('overlay:payload', () => windowManager.currentOverlayPayload);

  ipcMain.handle('overlay:finish', (_e, recordInput: Omit<HistoryRecord, 'id' | 'timestamp' | 'dateKey' | 'timeLabel'>) => {
    clearPendingReminderTimers();
    windowManager.closeOverlay();
    const countedValid = recordInput.status === 'done' || (recordInput.status === 'partial' && recordInput.durationSec >= 10);
    scheduler.completeSession(recordInput.tier, countedValid);
    if (countedValid || recordInput.completedReps > 0) {
      configStore.appendHistory(makeRecord(recordInput));
    }
    return true;
  });

  ipcMain.handle('overlay:snooze', (_e, req: { tier: ExerciseTier; minutes?: number }) => {
    clearPendingReminderTimers();
    const mins = req.minutes || configStore.getSettings().defaultSnooze;
    windowManager.closeOverlay();
    scheduler.snooze(req.tier, mins);
    logReminderEvent(req.tier, 'snoozed', `已推迟 ${mins} 分钟`);
    return true;
  });

  ipcMain.handle('overlay:skip', (_e, tier: ExerciseTier) => {
    clearPendingReminderTimers();
    windowManager.closeOverlay();
    scheduler.skipBreak(tier);
    logReminderEvent(tier, 'skipped', '已跳过本次提醒');
    return true;
  });

  ipcMain.handle('overlay:set-mouse-ignore', (_e, ignore: boolean) => {
    return windowManager.setOverlayIgnoreMouseEvents(Boolean(ignore));
  });

  ipcMain.handle('scheduler:pause', (_e, minutes: number) => {
    scheduler.pauseForMinutes(minutes);
    return scheduler.getSnapshot();
  });

  ipcMain.handle('scheduler:toggle-dnd', () => scheduler.toggleManualDnd());

  ipcMain.handle('notifications:test', async () => {
    if (!notificationRegistered) {
      notificationRegistered = await platform.ensureNotificationRegistration(
        APP_USER_MODEL_ID,
        APP_DISPLAY_NAME,
        externalIconPngPath,
        externalIconIcoPath
      );
    }
    const supported = Notification.isSupported();
    const osName = process.platform === 'darwin' ? 'macOS' : 'Windows';
    const ok = sendNativeToast({
      title: '通知测试成功',
      body: `${osName} 原生通知已就绪，到点提醒可直接在这里开始或推迟。`,
      launchUrl: 'movebit://action?cmd=open',
      actions: [{ label: '打开看板', protocolUrl: 'movebit://action?cmd=open' }],
      onClick: () => windowManager.showMainWindow('dashboard')
    });
    return { ok, supported };
  });

  ipcMain.handle('notifications:open-system-settings', async () => {
    return platform.openNotificationSettings();
  });

  ipcMain.handle('app:asset-paths', () => {
    if (process.env.VITE_DEV_SERVER_URL) {
      return {
        wasmUrl: `${process.env.VITE_DEV_SERVER_URL}/wasm`,
        modelUrl: `${process.env.VITE_DEV_SERVER_URL}/models/pose_landmarker_lite.task`,
        handModelUrl: `${process.env.VITE_DEV_SERVER_URL}/models/hand_landmarker.task`
      };
    }
    return {
      wasmUrl: 'movebit-asset://wasm',
      modelUrl: 'movebit-asset://models/pose_landmarker_lite.task',
      handModelUrl: 'movebit-asset://models/hand_landmarker.task'
    };
  });
}

if (gotLock) {
  app.whenReady().then(() => {
    if (process.platform === 'win32') {
      app.setAppUserModelId(APP_USER_MODEL_ID);
    }

  // Zero-copy streaming of offline MediaPipe WASM & model files via Chromium net.fetch
  protocol.handle('movebit-asset', async (request) => {
    const url = new URL(request.url);
    const host = url.hostname; // 'wasm' or 'models'
    const relPath = decodeURIComponent(url.pathname).replace(/^\/+/, '');
    if ((host !== 'wasm' && host !== 'models') || relPath.includes('..')) {
      return new Response('Forbidden', { status: 403 });
    }
    const baseRes = app.isPackaged ? process.resourcesPath : path.join(path.resolve(__dirname, '..'), 'public');
    const filePath = path.join(baseRes, host, relPath);
    if (!fs.existsSync(filePath)) {
      return new Response('Not Found', { status: 404 });
    }
    const ext = path.extname(filePath).toLowerCase();
    const mime =
      ext === '.wasm'
        ? 'application/wasm'
        : ext === '.js' || ext === '.mjs'
          ? 'application/javascript'
          : 'application/octet-stream';
    const upstream = await net.fetch(pathToFileURL(filePath).href);
    return new Response(upstream.body, {
      status: upstream.status,
      headers: {
        'Content-Type': mime,
        'Access-Control-Allow-Origin': '*',
        'Cache-Control': 'no-store'
      }
    });
  });

  // Allow camera access cleanly for local renderer without noisy prompt hangs
  session.defaultSession.setPermissionRequestHandler((_wc, permission, callback) => {
    callback(permission === 'media' || permission === 'notifications');
  });

  platform = createPlatformAdapter();
  const dataDir = resolveDataDir();
  configStore = new ConfigStore(dataDir);
  const upgradePrep = configStore.prepareForAppVersion(app.getVersion());
  if (upgradePrep.upgraded && configStore.getSettings().autoStart) {
    // Re-register login auto-start so upgraded installs always point to the newest executable path
    platform.setAutoStart(true);
  }
  configStore.startWatchingAppearance();
  updateChecker = new UpdateChecker({
    currentVersion: app.getVersion(),
    platform: process.platform,
    arch: process.arch,
    fetcher: (url, init) => net.fetch(url, init)
  });

  const extIcons = resolveExternalIcons(dataDir);
  externalIconPngPath = extIcons.png;
  externalIconIcoPath = extIcons.ico;
  void platform
    .ensureNotificationRegistration(APP_USER_MODEL_ID, APP_DISPLAY_NAME, externalIconPngPath, externalIconIcoPath)
    .then((ok) => {
      notificationRegistered = ok;
    });

  windowManager = new WindowManager({
    preloadPath: path.join(__dirname, 'preload.js'),
    iconPath: fs.existsSync(externalIconIcoPath) ? externalIconIcoPath : externalIconPngPath,
    platform,
    getSettings: () => configStore.getSettings(),
    getAppearance: () => configStore.getAppearance()
  });

  scheduler = new BreakScheduler(configStore.getSettings(), {
    onTriggerBreak: (tier, snoozeStreak) => {
      triggerBreakReminder(tier, snoozeStreak);
    },
    onDndDefer: (tier, reason) => {
      const label = tier === 'macro' ? '站立锻炼' : '轻放松';
      const why = reason === 'camera' ? '摄像头使用中' : '全屏播放或演示';
      const buf = configStore.getSettings().postMeetingBufferMin;
      sendNativeToast({
        title: `本次${label}已自动顺延`,
        body: `检测到${why}，结束后缓冲 ${buf} 分钟再提醒。`,
        launchUrl: `movebit://action?cmd=start&tier=${tier}`,
        actions: [{ label: '立刻开始', protocolUrl: `movebit://action?cmd=start&tier=${tier}` }],
        onClick: () => launchWorkoutOverlay(tier)
      });
      logReminderEvent(tier, 'snoozed', `${why}，已发送系统通知并顺延`);
    },
    onSnapshot: (snap) => {
      trayManager?.updateFromSnapshot(snap);
      windowManager.broadcast('scheduler:snapshot', snap);
    }
  });

  trayManager = new TrayManager(extIcons.trayActive, extIcons.trayPaused, {
    onOpenDashboard: () => windowManager.showMainWindow('dashboard'),
    onStartMicro: () => launchWorkoutOverlay('micro'),
    onStartMacro: () => launchWorkoutOverlay('macro'),
    onPauseOneHour: () => scheduler.pauseForMinutes(60),
    onToggleDnd: () => scheduler.toggleManualDnd(),
    onQuit: () => {
      windowManager.setQuitting(true);
      app.quit();
    }
  });
  trayManager.init();

  configStore.on('appearance-changed', (config) => {
    windowManager.syncThemeAcrossWindows();
    windowManager.broadcast('appearance:changed', config);
  });
  configStore.on('settings-changed', (settings) => {
    windowManager.broadcast('settings:changed', settings);
  });
  configStore.on('history-changed', (records) => {
    windowManager.broadcast('history:changed', records);
  });

  nativeTheme.on('updated', () => windowManager.syncThemeAcrossWindows());

  // Lock-screen & Sleep monitoring
  powerMonitor.on('lock-screen', () => scheduler.setScreenLocked(true));
  powerMonitor.on('unlock-screen', () => scheduler.setScreenLocked(false));
  powerMonitor.on('suspend', () => scheduler.setScreenLocked(true));
  powerMonitor.on('resume', () => scheduler.setScreenLocked(false));

  registerIpc();

  const launchedFromProtocol = handleProtocolArgs(process.argv);
  const startHidden = process.argv.includes('--hidden');
  if (!startHidden && !launchedFromProtocol) {
    windowManager.showMainWindow();
  } else if (startHidden && !launchedFromProtocol) {
    // Reclaim startup working set across Browser/GPU/Utility when booting silently to tray
    windowManager.scheduleMemoryTrimIfIdle(2500);
  }

  let lastTickMs = Date.now();
  tickInterval = setInterval(() => {
    const nowMs = Date.now();
    const dtSec = Math.min(10, Math.max(0.5, (nowMs - lastTickMs) / 1000));
    lastTickMs = nowMs;
    const idleSec = powerMonitor.getSystemIdleTime();
    void scheduler.tick(dtSec, idleSec, new Date(nowMs), () => platform.checkDndStatus());
  }, 1000);
});

app.on('second-instance', (_event, commandLine) => {
  if (!handleProtocolArgs(commandLine)) {
    windowManager?.showMainWindow('dashboard');
  }
});

app.on('open-url', (event, url) => {
  event.preventDefault();
  handleProtocolArgs([url]);
});

app.on('activate', () => {
  windowManager?.showMainWindow('dashboard');
});

app.on('window-all-closed', () => {
  // Stay resident in system tray / menu bar unless quitting explicitly
});

  app.on('before-quit', () => {
    clearPendingReminderTimers();
    if (tickInterval) clearInterval(tickInterval);
    configStore?.stopWatching();
    trayManager?.destroy();
    windowManager?.setQuitting(true);
    windowManager?.destroyAll();
  });
}
