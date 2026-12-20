import fs from 'node:fs';
import path from 'node:path';
import { app, BrowserWindow, screen, shell, systemPreferences } from 'electron';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import type { DndCheckResult, PlatformAdapter } from './types';

const execFileAsync = promisify(execFile);

type QueryNotifFn = (outState: number[]) => number;
interface DwmMargins {
  cxLeftWidth: number;
  cxRightWidth: number;
  cyTopHeight: number;
  cyBottomHeight: number;
}
type DwmExtendFn = (hwnd: bigint, margins: DwmMargins) => number;
type DwmSetAttrFn = (hwnd: bigint, attr: number, val: number[], size: number) => number;
type DwmFlushFn = () => number;

let queryNotificationStateFn: QueryNotifFn | null = null;
let koffiInitAttempted = false;

let dwmExtendFn: DwmExtendFn | null = null;
let dwmSetAttrFn: DwmSetAttrFn | null = null;
let dwmFlushFn: DwmFlushFn | null = null;
let dwmInitAttempted = false;

let getCurrentProcessFn: (() => bigint) | null = null;
let openProcessFn: ((access: number, inherit: number, pid: number) => bigint) | null = null;
let closeHandleFn: ((handle: bigint) => number) | null = null;
let setProcessWorkingSetSizeFn: ((hProcess: bigint, minSize: bigint, maxSize: bigint) => number) | null = null;
let memTrimInitAttempted = false;

const PROCESS_SET_QUOTA = 0x0100;
const PROCESS_QUERY_LIMITED_INFORMATION = 0x1000;

const FULL_CLIENT_MARGINS: DwmMargins = {
  cxLeftWidth: -1,
  cxRightWidth: -1,
  cyTopHeight: -1,
  cyBottomHeight: -1
};
const DWMWA_USE_IMMERSIVE_DARK_MODE = 20;
const DWMWA_WINDOW_CORNER_PREFERENCE = 33;
const DWMWA_BORDER_COLOR = 34;
const DWMWA_SYSTEMBACKDROP_TYPE = 38;
const DWMWCP_DONOTROUND = 1;
const DWMWCP_ROUND = 2; // Authentic Windows 11 default rounded corners + hairline border
const DWMWA_COLOR_DEFAULT = 0xffffffff;
const DWMSBT_TRANSIENTWINDOW = 3; // Windows 11 Native Acrylic

function initWin32DwmBackdrop(): void {
  if (dwmInitAttempted) return;
  dwmInitAttempted = true;
  if (process.platform !== 'win32') return;
  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const koffi = require('koffi');
    const dwmapi = koffi.load('dwmapi.dll');
    koffi.struct('MOVEBIT_DWM_MARGINS', {
      cxLeftWidth: 'int',
      cxRightWidth: 'int',
      cyTopHeight: 'int',
      cyBottomHeight: 'int'
    });
    dwmExtendFn = dwmapi.func('long __stdcall DwmExtendFrameIntoClientArea(uintptr_t hWnd, const MOVEBIT_DWM_MARGINS *pMarInset)');
    dwmSetAttrFn = dwmapi.func('long __stdcall DwmSetWindowAttribute(uintptr_t hwnd, uint32 dwAttribute, const uint32 *pvAttribute, uint32 cbAttribute)');
    dwmFlushFn = dwmapi.func('long __stdcall DwmFlush()');
  } catch (err) {
    console.warn('[windowsAdapter] dwmapi native acrylic guard unavailable:', (err as Error).message);
    dwmExtendFn = null;
    dwmSetAttrFn = null;
    dwmFlushFn = null;
  }
}

function getWin32Hwnd(win: BrowserWindow): bigint | null {
  if (!win || win.isDestroyed()) return null;
  try {
    const buf = win.getNativeWindowHandle();
    if (buf.length >= 8) return buf.readBigUInt64LE(0);
    if (buf.length >= 4) return BigInt(buf.readUInt32LE(0));
  } catch {
    return null;
  }
  return null;
}

function restoreWin32DwmAcrylic(
  win: BrowserWindow,
  isDark: boolean,
  shouldRound = true,
  flush = false
): void {
  if (process.platform !== 'win32' || !win || win.isDestroyed()) return;
  initWin32DwmBackdrop();
  if (!dwmExtendFn || !dwmSetAttrFn) return;
  const hwnd = getWin32Hwnd(win);
  if (hwnd === null) return;
  try {
    // Re-extend DWM glass sheet into full client area: Chromium's UpdateDwmFrame()
    // resets margins to (0,0,1,0) on maximize/restore/resize/WM_DPICHANGED, which
    // otherwise kills native Acrylic blur across the entire client area.
    dwmExtendFn(hwnd, FULL_CLIENT_MARGINS);
    dwmSetAttrFn(hwnd, DWMWA_USE_IMMERSIVE_DARK_MODE, [isDark ? 1 : 0], 4);
    dwmSetAttrFn(hwnd, DWMWA_SYSTEMBACKDROP_TYPE, [DWMSBT_TRANSIENTWINDOW], 4);

    // Apply Windows 11 native default rounded corners & hairline border when restored,
    // staying flush square when maximized or fullscreen.
    const applyRound = shouldRound && !win.isMaximized() && !win.isFullScreen();
    dwmSetAttrFn(hwnd, DWMWA_WINDOW_CORNER_PREFERENCE, [applyRound ? DWMWCP_ROUND : DWMWCP_DONOTROUND], 4);
    if (applyRound) {
      dwmSetAttrFn(hwnd, DWMWA_BORDER_COLOR, [DWMWA_COLOR_DEFAULT], 4);
    }
    if (flush && dwmFlushFn) {
      dwmFlushFn();
    }
  } catch {
    // Ignore transient HWND teardown races
  }
}

function initWin32FullscreenDetector(): void {
  if (koffiInitAttempted) return;
  koffiInitAttempted = true;
  if (process.platform !== 'win32') return;
  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const koffi = require('koffi');
    const shell32 = koffi.load('shell32.dll');
    queryNotificationStateFn = shell32.func('int __stdcall SHQueryUserNotificationState(_Out_ int *pquns)');
  } catch (err) {
    console.warn('[windowsAdapter] SHQueryUserNotificationState unavailable:', (err as Error).message);
    queryNotificationStateFn = null;
  }
}

function isFullscreenAppActive(): boolean {
  initWin32FullscreenDetector();
  if (!queryNotificationStateFn) return false;
  try {
    const out = [0];
    const hr = queryNotificationStateFn(out);
    if (hr !== 0) return false;
    // QUNS_BUSY = 2, QUNS_RUNNING_D3D_FULL_SCREEN = 3, QUNS_PRESENTATION_MODE = 4
    const state = out[0];
    return state === 2 || state === 3 || state === 4;
  } catch {
    return false;
  }
}

async function isWebcamUsedByOtherApp(): Promise<boolean> {
  if (process.platform !== 'win32') return false;
  const rootKey = 'HKCU\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\CapabilityAccessManager\\ConsentStore\\webcam';
  try {
    const { stdout } = await execFileAsync('reg.exe', ['query', rootKey, '/s'], {
      timeout: 2500,
      windowsHide: true
    });
    const sections = stdout.split(/\r?\n\r?\n/);
    for (const section of sections) {
      const lines = section.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
      if (lines.length === 0) continue;
      const header = lines[0].toLowerCase();
      // Skip our own Electron / MoveBit entries
      if (header.includes('movebit') || header.includes('electron.exe')) continue;
      let startVal = '';
      let stopVal = '';
      for (const line of lines) {
        if (line.startsWith('LastUsedTimeStart')) {
          const parts = line.split(/\s+/);
          startVal = parts[parts.length - 1] || '';
        } else if (line.startsWith('LastUsedTimeStop')) {
          const parts = line.split(/\s+/);
          stopVal = parts[parts.length - 1] || '';
        }
      }
      // When an app currently holds the webcam, Windows sets LastUsedTimeStart > 0 and LastUsedTimeStop == 0x0
      if (startVal && startVal !== '0x0' && (stopVal === '0x0' || stopVal === '0')) {
        return true;
      }
    }
    return false;
  } catch {
    return false;
  }
}

export class WindowsPlatformAdapter implements PlatformAdapter {
  private lastCamCheckAt = 0;
  private lastCamBusy = false;
  private readonly guardedWindows = new WeakSet<BrowserWindow>();
  private readonly windowDarkState = new WeakMap<BrowserWindow, boolean>();
  private readonly windowRoundedState = new WeakMap<BrowserWindow, boolean>();

  private attachDwmAcrylicGuard(win: BrowserWindow): void {
    if (process.platform !== 'win32' || win.isDestroyed() || this.guardedWindows.has(win)) return;
    this.guardedWindows.add(win);

    let settle1: NodeJS.Timeout | null = null;
    let settle2: NodeJS.Timeout | null = null;

    const getDark = () => this.windowDarkState.get(win) ?? true;
    const getRounded = () => this.windowRoundedState.get(win) ?? true;
    const scheduleRestore = () => {
      if (win.isDestroyed()) return;
      setImmediate(() => restoreWin32DwmAcrylic(win, getDark(), getRounded(), false));
      if (settle1) clearTimeout(settle1);
      if (settle2) clearTimeout(settle2);
      settle1 = setTimeout(() => restoreWin32DwmAcrylic(win, getDark(), getRounded(), true), 45);
      settle2 = setTimeout(() => restoreWin32DwmAcrylic(win, getDark(), getRounded(), true), 160);
    };

    const winEvents = [
      'show',
      'maximize',
      'unmaximize',
      'restore',
      'resize',
      'resized',
      'moved',
      'focus',
      'enter-full-screen',
      'leave-full-screen'
    ] as const;
    for (const ev of winEvents) {
      win.on(ev as 'resize', scheduleRestore);
    }

    // Hook exact Win32 messages where Chromium's HWNDMessageHandler calls UpdateDwmFrame()
    const win32Msgs = [
      0x0005, // WM_SIZE
      0x0047, // WM_WINDOWPOSCHANGED
      0x0232, // WM_EXITSIZEMOVE
      0x02E0, // WM_DPICHANGED (cross-monitor DPI/resolution drag)
      0x031E  // WM_DWMCOMPOSITIONCHANGED
    ];
    for (const msg of win32Msgs) {
      try {
        win.hookWindowMessage(msg, () => {
          restoreWin32DwmAcrylic(win, getDark(), getRounded(), false);
          scheduleRestore();
        });
      } catch {
        // Ignore if message hook unavailable
      }
    }

    const onDisplayMetrics = () => scheduleRestore();
    screen.on('display-metrics-changed', onDisplayMetrics);

    win.on('closed', () => {
      if (settle1) clearTimeout(settle1);
      if (settle2) clearTimeout(settle2);
      screen.removeListener('display-metrics-changed', onDisplayMetrics);
    });
  }

  applyMainAcrylic(win: BrowserWindow, isDark: boolean): void {
    if (process.platform === 'win32') {
      this.windowDarkState.set(win, isDark);
      this.windowRoundedState.set(win, true);
      try {
        win.setBackgroundMaterial('acrylic');
      } catch (err) {
        console.warn('[windowsAdapter] setBackgroundMaterial(acrylic) failed:', (err as Error).message);
      }
      this.updateTitleBarTheme(win, isDark);
      this.attachDwmAcrylicGuard(win);
      restoreWin32DwmAcrylic(win, isDark, true, true);
    }
  }

  applyOverlayAcrylic(win: BrowserWindow, rounded = false): void {
    if (process.platform === 'win32') {
      this.windowDarkState.set(win, true);
      this.windowRoundedState.set(win, rounded);
      try {
        win.setBackgroundMaterial('acrylic');
      } catch {
        // Fallback relies on CSS translucent frosted layer
      }
      this.attachDwmAcrylicGuard(win);
      restoreWin32DwmAcrylic(win, true, rounded, true);
    }
  }

  updateTitleBarTheme(win: BrowserWindow, isDark: boolean): void {
    if (process.platform !== 'win32' || win.isDestroyed()) return;
    this.windowDarkState.set(win, isDark);
    try {
      win.setTitleBarOverlay({
        color: '#00000000',
        symbolColor: isDark ? '#F2F5F9' : '#1A212B',
        height: 40
      });
    } catch {
      // Ignored on frameless windows
    }
    restoreWin32DwmAcrylic(win, isDark, this.windowRoundedState.get(win) ?? true, true);
  }

  getSystemAccentHex(): string | null {
    try {
      const raw = systemPreferences.getAccentColor();
      if (raw && raw.length >= 6) {
        return '#' + raw.slice(0, 6).toUpperCase();
      }
    } catch {
      return null;
    }
    return null;
  }

  setAutoStart(enabled: boolean): boolean {
    if (process.platform !== 'win32') return false;
    try {
      app.setLoginItemSettings({
        openAtLogin: enabled,
        path: process.execPath,
        args: app.isPackaged ? ['--hidden'] : [app.getAppPath(), '--hidden']
      });
      return true;
    } catch (err) {
      console.warn('[windowsAdapter] setAutoStart failed:', (err as Error).message);
      return false;
    }
  }

  getAutoStart(): boolean {
    if (process.platform !== 'win32') return false;
    try {
      return Boolean(app.getLoginItemSettings().openAtLogin);
    } catch {
      return false;
    }
  }

  async ensureNotificationRegistration(
    appId: string,
    displayName: string,
    iconPngPath: string,
    iconIcoPath: string
  ): Promise<boolean> {
    if (process.platform !== 'win32') return false;
    let ok = false;

    // 1. Register HKCU AppUserModelId so Windows 11 Action Center displays app name & icon
    const keyPath = `HKCU\\Software\\Classes\\AppUserModelId\\${appId}`;
    try {
      await execFileAsync(
        'reg.exe',
        ['add', keyPath, '/v', 'DisplayName', '/t', 'REG_SZ', '/d', displayName, '/f'],
        { timeout: 2500, windowsHide: true }
      );
      if (iconPngPath && fs.existsSync(iconPngPath)) {
        await execFileAsync(
          'reg.exe',
          ['add', keyPath, '/v', 'IconUri', '/t', 'REG_SZ', '/d', iconPngPath, '/f'],
          { timeout: 2500, windowsHide: true }
        );
      }
      await execFileAsync(
        'reg.exe',
        ['add', keyPath, '/v', 'IconBackgroundColor', '/t', 'REG_SZ', '/d', '0', '/f'],
        { timeout: 2500, windowsHide: true }
      );
      ok = true;
    } catch (err) {
      console.warn('[windowsAdapter] HKCU AppUserModelId registration skipped:', (err as Error).message);
    }

    // 2. For packaged MoveBit.exe, create/update Start Menu shortcut with AUMID + movebit:// protocol
    if (app.isPackaged) {
      try {
        const appData = process.env.APPDATA;
        if (appData) {
          const programsDir = path.join(appData, 'Microsoft', 'Windows', 'Start Menu', 'Programs');
          fs.mkdirSync(programsDir, { recursive: true });
          const shortcutPath = path.join(programsDir, `${displayName}.lnk`);
          const operation = fs.existsSync(shortcutPath) ? 'update' : 'create';
          const written = shell.writeShortcutLink(shortcutPath, operation, {
            target: process.execPath,
            cwd: path.dirname(process.execPath),
            description: `${displayName} 办公微运动提醒`,
            icon: fs.existsSync(iconIcoPath) ? iconIcoPath : process.execPath,
            iconIndex: 0,
            appUserModelId: appId
          });
          if (written) ok = true;
        }
      } catch (err) {
        console.warn('[windowsAdapter] Start Menu shortcut update skipped:', (err as Error).message);
      }

      try {
        app.setAsDefaultProtocolClient('movebit');
      } catch (err) {
        console.warn('[windowsAdapter] Protocol registration skipped:', (err as Error).message);
      }
    }

    return ok;
  }

  async openNotificationSettings(): Promise<boolean> {
    try {
      await shell.openExternal('ms-settings:notifications');
      return true;
    } catch {
      return false;
    }
  }

  async ensureCameraPermission(): Promise<boolean> {
    return true;
  }

  async checkDndStatus(): Promise<DndCheckResult> {
    if (isFullscreenAppActive()) {
      return { busy: true, reason: 'fullscreen' };
    }
    const now = Date.now();
    if (now - this.lastCamCheckAt > 6000) {
      this.lastCamCheckAt = now;
      this.lastCamBusy = await isWebcamUsedByOtherApp();
    }
    if (this.lastCamBusy) {
      return { busy: true, reason: 'camera' };
    }
    return { busy: false, reason: 'none' };
  }

  trimProcessWorkingSets(pids: number[]): void {
    if (process.platform !== 'win32') return;
    if (!memTrimInitAttempted) {
      memTrimInitAttempted = true;
      try {
        // eslint-disable-next-line @typescript-eslint/no-var-requires
        const koffi = require('koffi');
        const kernel32 = koffi.load('kernel32.dll');
        getCurrentProcessFn = kernel32.func('uintptr_t __stdcall GetCurrentProcess()');
        openProcessFn = kernel32.func(
          'uintptr_t __stdcall OpenProcess(uint32 dwDesiredAccess, int bInheritHandle, uint32 dwProcessId)'
        );
        closeHandleFn = kernel32.func('int __stdcall CloseHandle(uintptr_t hObject)');
        setProcessWorkingSetSizeFn = kernel32.func(
          'int __stdcall SetProcessWorkingSetSize(uintptr_t hProcess, uintptr_t dwMinimumWorkingSetSize, uintptr_t dwMaximumWorkingSetSize)'
        );
      } catch {
        getCurrentProcessFn = null;
        openProcessFn = null;
        closeHandleFn = null;
        setProcessWorkingSetSizeFn = null;
      }
    }
    if (!setProcessWorkingSetSizeFn) return;
    const negOne = BigInt.asUintN(64, -1n);
    const seen = new Set<number>();

    // Always trim our own main browser process first
    if (getCurrentProcessFn) {
      try {
        seen.add(process.pid);
        setProcessWorkingSetSizeFn(getCurrentProcessFn(), negOne, negOne);
      } catch {
        // Ignore harmless trim error
      }
    }

    // Trim Chromium child processes (GPU + NetworkService) so idle tray RAM stays minimal
    if (!openProcessFn || !closeHandleFn) return;
    for (const pid of pids) {
      if (!Number.isInteger(pid) || pid <= 0 || seen.has(pid)) continue;
      seen.add(pid);
      try {
        const hProc = openProcessFn(PROCESS_SET_QUOTA | PROCESS_QUERY_LIMITED_INFORMATION, 0, pid);
        if (hProc) {
          try {
            setProcessWorkingSetSizeFn(hProc, negOne, negOne);
          } finally {
            closeHandleFn(hProc);
          }
        }
      } catch {
        // Ignore transient child process exit races
      }
    }
  }
}
