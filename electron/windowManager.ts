import path from 'node:path';
import { app, BrowserWindow, nativeTheme, screen, session, type BrowserWindowConstructorOptions } from 'electron';
import type { AppearanceConfig, ExerciseTier, OverlayLaunchPayload, SettingsConfig } from './sharedTypes';
import type { PlatformAdapter } from './platform/types';

export class WindowManager {
  private mainWin: BrowserWindow | null = null;
  private preAlertWin: BrowserWindow | null = null;
  private overlayWin: BrowserWindow | null = null;
  private isQuitting = false;
  private sleepReleaseTimer: NodeJS.Timeout | null = null;
  private memTrimTimer: NodeJS.Timeout | null = null;
  private memTrimFollowupTimer: NodeJS.Timeout | null = null;

  private readonly preloadPath: string;
  private readonly iconPath: string;
  private readonly platform: PlatformAdapter;
  private readonly getSettings: () => SettingsConfig;
  private readonly getAppearance: () => AppearanceConfig;

  public currentOverlayPayload: OverlayLaunchPayload | null = null;
  public currentPreAlertPayload: { tier: ExerciseTier; snoozeStreak: number } | null = null;

  constructor(opts: {
    preloadPath: string;
    iconPath: string;
    platform: PlatformAdapter;
    getSettings: () => SettingsConfig;
    getAppearance: () => AppearanceConfig;
  }) {
    this.preloadPath = opts.preloadPath;
    this.iconPath = opts.iconPath;
    this.platform = opts.platform;
    this.getSettings = opts.getSettings;
    this.getAppearance = opts.getAppearance;
  }

  public setQuitting(quitting: boolean): void {
    this.isQuitting = quitting;
  }

  private baseWebPreferences(): NonNullable<BrowserWindowConstructorOptions['webPreferences']> {
    return {
      preload: this.preloadPath,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      spellcheck: false
    };
  }

  private resolveIsDark(): boolean {
    const mode = this.getAppearance().themeMode;
    if (mode === 'dark') return true;
    if (mode === 'light') return false;
    return nativeTheme.shouldUseDarkColors;
  }

  private loadView(win: BrowserWindow, view: 'main' | 'prealert' | 'overlay'): void {
    const devUrl = process.env.VITE_DEV_SERVER_URL;
    if (devUrl) {
      win.loadURL(`${devUrl}#/${view}`);
    } else {
      win.loadFile(path.join(path.resolve(__dirname, '..'), 'dist', 'index.html'), { hash: `/${view}` });
    }
  }

  private hasAnyLiveWindow(): boolean {
    return (
      Boolean(this.mainWin && !this.mainWin.isDestroyed()) ||
      Boolean(this.preAlertWin && !this.preAlertWin.isDestroyed()) ||
      Boolean(this.overlayWin && !this.overlayWin.isDestroyed())
    );
  }

  private cancelMemoryTrim(): void {
    if (this.memTrimTimer) {
      clearTimeout(this.memTrimTimer);
      this.memTrimTimer = null;
    }
    if (this.memTrimFollowupTimer) {
      clearTimeout(this.memTrimFollowupTimer);
      this.memTrimFollowupTimer = null;
    }
  }

  private runIdleMemoryTrim(): void {
    if (this.isQuitting || this.hasAnyLiveWindow()) return;
    void session.defaultSession.clearCache().catch(() => {});
    void session.defaultSession.clearCodeCaches({}).catch(() => {});
    const pids = app.getAppMetrics().map((m) => m.pid);
    this.platform.trimProcessWorkingSets(pids);
  }

  public scheduleMemoryTrimIfIdle(delayMs = 1400): void {
    this.cancelMemoryTrim();
    if (this.isQuitting) return;
    this.memTrimTimer = setTimeout(() => {
      this.memTrimTimer = null;
      this.runIdleMemoryTrim();
      // Second gentle pass reclaims late GPU/network teardown buffers cleanly
      this.memTrimFollowupTimer = setTimeout(() => {
        this.memTrimFollowupTimer = null;
        this.runIdleMemoryTrim();
      }, 4500);
    }, delayMs);
  }

  public showMainWindow(initialPage?: string): BrowserWindow {
    this.cancelMemoryTrim();
    if (this.sleepReleaseTimer) {
      clearTimeout(this.sleepReleaseTimer);
      this.sleepReleaseTimer = null;
    }

    if (this.mainWin && !this.mainWin.isDestroyed()) {
      if (this.mainWin.isMinimized()) this.mainWin.restore();
      this.mainWin.show();
      this.mainWin.focus();
      if (initialPage) {
        this.mainWin.webContents.send('nav:goto', initialPage);
      }
      return this.mainWin;
    }

    const isDark = this.resolveIsDark();
    const isMac = process.platform === 'darwin';
    if (isMac) {
      void app.dock?.show();
    }

    const winOptions: BrowserWindowConstructorOptions = {
      width: 1080,
      height: 740,
      minWidth: 860,
      minHeight: 620,
      show: false,
      icon: this.iconPath,
      title: '动弹动弹',
      roundedCorners: true,
      backgroundColor: '#00000000',
      webPreferences: this.baseWebPreferences(),
      ...(isMac
        ? {
            titleBarStyle: 'hiddenInset',
            trafficLightPosition: { x: 14, y: 12 },
            vibrancy: 'under-window',
            visualEffectState: 'active'
          }
        : {
            backgroundMaterial: 'acrylic',
            titleBarStyle: 'hidden',
            titleBarOverlay: {
              color: '#00000000',
              symbolColor: isDark ? '#F2F5F9' : '#1A212B',
              height: 40
            }
          })
    };

    const win = new BrowserWindow(winOptions);

    this.platform.applyMainAcrylic(win, isDark);
    this.loadView(win, 'main');

    win.once('ready-to-show', () => {
      if (!win.isDestroyed()) {
        win.show();
        if (initialPage) {
          win.webContents.send('nav:goto', initialPage);
        }
      }
    });

    // Background-sleep renderer release optimization when closing to tray
    win.on('close', (event) => {
      if (!this.isQuitting && this.getSettings().closeToTray) {
        event.preventDefault();
        win.hide();
        if (this.sleepReleaseTimer) clearTimeout(this.sleepReleaseTimer);
        this.sleepReleaseTimer = setTimeout(() => {
          this.sleepReleaseTimer = null;
          if (this.mainWin && !this.mainWin.isDestroyed() && !this.mainWin.isVisible()) {
            this.mainWin.destroy();
            this.mainWin = null;
            if (process.platform === 'darwin' && !this.hasAnyLiveWindow()) {
              app.dock?.hide();
            }
            this.scheduleMemoryTrimIfIdle();
          }
        }, 1200);
      }
    });

    win.on('closed', () => {
      if (this.mainWin === win) {
        this.mainWin = null;
        this.scheduleMemoryTrimIfIdle();
      }
    });

    this.mainWin = win;
    return win;
  }

  public showPreAlert(tier: ExerciseTier, snoozeStreak: number): void {
    this.cancelMemoryTrim();
    this.closePreAlert();
    this.currentPreAlertPayload = { tier, snoozeStreak };

    const { workArea } = screen.getPrimaryDisplay();
    const width = 352;
    const height = 186;
    const x = Math.round(workArea.x + workArea.width - width - 20);
    const y = Math.round(workArea.y + workArea.height - height - 20);

    const win = new BrowserWindow({
      width,
      height,
      x,
      y,
      frame: false,
      transparent: true,
      resizable: false,
      movable: false,
      minimizable: false,
      maximizable: false,
      skipTaskbar: true,
      alwaysOnTop: true,
      focusable: false,
      show: false,
      webPreferences: this.baseWebPreferences()
    });

    win.setAlwaysOnTop(true, 'floating');
    this.loadView(win, 'prealert');
    win.once('ready-to-show', () => {
      if (!win.isDestroyed()) win.showInactive();
    });
    win.on('closed', () => {
      if (this.preAlertWin === win) {
        this.preAlertWin = null;
        this.scheduleMemoryTrimIfIdle();
      }
    });
    this.preAlertWin = win;
  }

  public closePreAlert(): void {
    this.currentPreAlertPayload = null;
    if (this.preAlertWin && !this.preAlertWin.isDestroyed()) {
      this.preAlertWin.destroy();
    }
    this.preAlertWin = null;
    this.scheduleMemoryTrimIfIdle();
  }

  public showOverlay(payload: OverlayLaunchPayload): void {
    this.cancelMemoryTrim();
    this.closePreAlert();
    this.closeOverlay();
    this.currentOverlayPayload = payload;

    const mode = this.getSettings().workoutDisplayMode || 'fullscreen';
    const primary = screen.getPrimaryDisplay();
    const wa = primary.workArea;

    let options: BrowserWindowConstructorOptions;
    let onCreated: (win: BrowserWindow) => void;
    let onReady: (win: BrowserWindow) => void;

    const isMac = process.platform === 'darwin';
    const overlayMaterialOpts: Partial<BrowserWindowConstructorOptions> = isMac
      ? { vibrancy: 'hud', visualEffectState: 'active' }
      : { backgroundMaterial: 'acrylic' };

    if (mode === 'hud-only') {
      const { x, y, width, height } = wa;
      options = {
        x,
        y,
        width,
        height,
        frame: false,
        transparent: true,
        backgroundColor: '#00000000',
        hasShadow: false,
        resizable: false,
        movable: false,
        minimizable: false,
        maximizable: false,
        skipTaskbar: true,
        alwaysOnTop: true,
        show: false,
        webPreferences: this.baseWebPreferences()
      };
      onCreated = (win) => {
        win.setAlwaysOnTop(true, 'floating');
        win.setIgnoreMouseEvents(true, { forward: true });
      };
      onReady = (win) => {
        win.setBounds({ x, y, width, height });
        win.showInactive();
      };
    } else if (mode === 'windowed') {
      const width = Math.min(1040, Math.max(820, wa.width - 48));
      const height = Math.min(660, Math.max(540, wa.height - 48));
      const x = Math.round(wa.x + (wa.width - width) / 2);
      const y = Math.round(wa.y + (wa.height - height) / 2);
      options = {
        x,
        y,
        width,
        height,
        minWidth: 800,
        minHeight: 520,
        frame: false,
        resizable: true,
        movable: true,
        minimizable: true,
        maximizable: false,
        skipTaskbar: false,
        alwaysOnTop: false,
        icon: this.iconPath,
        title: '动弹动弹 运动引导',
        roundedCorners: true,
        backgroundColor: '#00000000',
        ...overlayMaterialOpts,
        show: false,
        webPreferences: this.baseWebPreferences()
      };
      onCreated = (win) => this.platform.applyOverlayAcrylic(win, true);
      onReady = (win) => {
        win.show();
        win.focus();
      };
    } else {
      const { x, y, width, height } = primary.bounds;
      options = {
        x,
        y,
        width,
        height,
        frame: false,
        resizable: false,
        movable: false,
        minimizable: false,
        maximizable: false,
        skipTaskbar: true,
        alwaysOnTop: true,
        backgroundColor: '#00000000',
        ...overlayMaterialOpts,
        roundedCorners: false,
        show: false,
        webPreferences: this.baseWebPreferences()
      };
      onCreated = (win) => {
        this.platform.applyOverlayAcrylic(win, false);
        win.setAlwaysOnTop(true, 'screen-saver');
        if (isMac) {
          win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
        }
      };
      onReady = (win) => {
        win.setBounds({ x, y, width, height });
        win.show();
        win.focus();
      };
    }

    const win = new BrowserWindow(options);
    onCreated(win);
    this.loadView(win, 'overlay');
    win.once('ready-to-show', () => {
      if (!win.isDestroyed()) onReady(win);
    });
    win.on('closed', () => {
      if (this.overlayWin === win) {
        this.overlayWin = null;
        this.currentOverlayPayload = null;
        this.scheduleMemoryTrimIfIdle();
      }
    });
    this.overlayWin = win;
  }

  public setOverlayIgnoreMouseEvents(ignore: boolean): boolean {
    if (!this.overlayWin || this.overlayWin.isDestroyed()) return false;
    if (this.getSettings().workoutDisplayMode === 'hud-only') {
      this.overlayWin.setIgnoreMouseEvents(Boolean(ignore), { forward: true });
      return true;
    }
    this.overlayWin.setIgnoreMouseEvents(false);
    return false;
  }

  public closeOverlay(): void {
    this.currentOverlayPayload = null;
    if (this.overlayWin && !this.overlayWin.isDestroyed()) {
      // Destroying guarantees Chromium immediately releases WebRTC camera stream & LED
      this.overlayWin.destroy();
    }
    this.overlayWin = null;
    this.scheduleMemoryTrimIfIdle();
  }

  public broadcast(channel: string, data: unknown): void {
    for (const win of [this.mainWin, this.preAlertWin, this.overlayWin]) {
      if (win && !win.isDestroyed()) {
        win.webContents.send(channel, data);
      }
    }
  }

  public syncThemeAcrossWindows(): void {
    const isDark = this.resolveIsDark();
    if (this.mainWin && !this.mainWin.isDestroyed()) {
      this.platform.updateTitleBarTheme(this.mainWin, isDark);
    }
    this.broadcast('theme:system-changed', {
      shouldUseDarkColors: nativeTheme.shouldUseDarkColors,
      systemAccentHex: this.platform.getSystemAccentHex()
    });
  }

  public getMainWindow(): BrowserWindow | null {
    return this.mainWin && !this.mainWin.isDestroyed() ? this.mainWin : null;
  }

  public destroyAll(): void {
    this.cancelMemoryTrim();
    if (this.sleepReleaseTimer) {
      clearTimeout(this.sleepReleaseTimer);
      this.sleepReleaseTimer = null;
    }
    this.closePreAlert();
    this.closeOverlay();
    if (this.mainWin && !this.mainWin.isDestroyed()) {
      this.mainWin.destroy();
    }
    this.mainWin = null;
  }
}
