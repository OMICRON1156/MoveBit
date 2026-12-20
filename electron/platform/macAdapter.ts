import { app, BrowserWindow, shell, systemPreferences } from 'electron';
import type { DndCheckResult, PlatformAdapter } from './types';

export class MacPlatformAdapter implements PlatformAdapter {
  applyMainAcrylic(win: BrowserWindow, _isDark: boolean): void {
    if (process.platform !== 'darwin' || win.isDestroyed()) return;
    try {
      win.setVibrancy('under-window');
    } catch {
      // Fallback gracefully on older macOS builds
    }
  }

  applyOverlayAcrylic(win: BrowserWindow, _rounded = false): void {
    if (process.platform !== 'darwin' || win.isDestroyed()) return;
    try {
      win.setVibrancy('hud');
    } catch {
      // Fallback relies on CSS translucent frosted layer
    }
  }

  updateTitleBarTheme(win: BrowserWindow, _isDark: boolean): void {
    if (process.platform !== 'darwin' || win.isDestroyed()) return;
    try {
      win.setVibrancy('under-window');
    } catch {
      // Ignore transient teardown races
    }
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
    if (process.platform !== 'darwin') return false;
    try {
      app.setLoginItemSettings({
        openAtLogin: enabled,
        openAsHidden: true,
        args: ['--hidden']
      });
      return true;
    } catch (err) {
      console.warn('[macAdapter] setAutoStart failed:', (err as Error).message);
      return false;
    }
  }

  getAutoStart(): boolean {
    if (process.platform !== 'darwin') return false;
    try {
      return Boolean(app.getLoginItemSettings().openAtLogin);
    } catch {
      return false;
    }
  }

  async ensureNotificationRegistration(
    _appId: string,
    _displayName: string,
    _iconPngPath: string,
    _iconIcoPath: string
  ): Promise<boolean> {
    if (process.platform === 'darwin' && app.isPackaged) {
      try {
        app.setAsDefaultProtocolClient('movebit');
      } catch {
        // Non-fatal on unsigned builds
      }
    }
    return true;
  }

  async openNotificationSettings(): Promise<boolean> {
    try {
      await shell.openExternal('x-apple.systempreferences:com.apple.Notifications-Settings.extension');
      return true;
    } catch {
      return false;
    }
  }

  async ensureCameraPermission(): Promise<boolean> {
    if (process.platform !== 'darwin') return true;
    try {
      const status = systemPreferences.getMediaAccessStatus('camera');
      if (status === 'granted') return true;
      if (status === 'not-determined') {
        return await systemPreferences.askForMediaAccess('camera');
      }
      return false;
    } catch {
      return true;
    }
  }

  async checkDndStatus(): Promise<DndCheckResult> {
    return { busy: false, reason: 'none' };
  }

  trimProcessWorkingSets(_pids: number[]): void {
    // macOS compressed memory & purgeable pages are managed natively by XNU
  }
}
