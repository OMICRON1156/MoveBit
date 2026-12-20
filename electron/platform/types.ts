import type { BrowserWindow } from 'electron';

export interface DndCheckResult {
  busy: boolean;
  reason: 'none' | 'camera' | 'fullscreen';
}

export interface PlatformAdapter {
  applyMainAcrylic(win: BrowserWindow, isDark: boolean): void;
  applyOverlayAcrylic(win: BrowserWindow, rounded?: boolean): void;
  updateTitleBarTheme(win: BrowserWindow, isDark: boolean): void;
  getSystemAccentHex(): string | null;
  setAutoStart(enabled: boolean): boolean;
  getAutoStart(): boolean;
  ensureNotificationRegistration(appId: string, displayName: string, iconPngPath: string, iconIcoPath: string): Promise<boolean>;
  openNotificationSettings(): Promise<boolean>;
  ensureCameraPermission(): Promise<boolean>;
  checkDndStatus(): Promise<DndCheckResult>;
  trimProcessWorkingSets(pids: number[]): void;
}
