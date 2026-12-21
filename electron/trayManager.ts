import { Menu, Tray, nativeImage } from 'electron';
import type { SchedulerSnapshot } from './sharedTypes';

export interface TrayCallbacks {
  onOpenDashboard: () => void;
  onStartMicro: () => void;
  onStartMacro: () => void;
  onPauseOneHour: () => void;
  onToggleDnd: () => void;
  onQuit: () => void;
}

export class TrayManager {
  private tray: Tray | null = null;
  private activeIconPath: string;
  private pausedIconPath: string;
  private callbacks: TrayCallbacks;
  private lastIconPaused = false;
  private lastDndManual = false;
  private lastTip = '';

  constructor(activeIconPath: string, pausedIconPath: string, callbacks: TrayCallbacks) {
    this.activeIconPath = activeIconPath;
    this.pausedIconPath = pausedIconPath;
    this.callbacks = callbacks;
  }

  private loadTrayIcon(iconPath: string): string | Electron.NativeImage {
    // Pass multi-DPI .ico directly on Windows; on macOS load PNG with automatic @2x Retina support
    if (iconPath.toLowerCase().endsWith('.ico')) {
      return iconPath;
    }
    const img = nativeImage.createFromPath(iconPath);
    if (process.platform === 'darwin') {
      return img.isEmpty() ? iconPath : img;
    }
    return img.resize({ width: 16, height: 16 });
  }

  public init(): void {
    if (this.tray) return;
    this.tray = new Tray(this.loadTrayIcon(this.activeIconPath));
    this.tray.setToolTip('动弹动弹');
    if (process.platform !== 'darwin') {
      this.tray.on('click', () => this.callbacks.onOpenDashboard());
      this.tray.on('double-click', () => this.callbacks.onOpenDashboard());
    }
    this.rebuildMenu(false);
  }

  private rebuildMenu(dndManual: boolean): void {
    if (!this.tray) return;
    const menu = Menu.buildFromTemplate([
      { label: '立刻轻放松', click: () => this.callbacks.onStartMicro() },
      { label: '立刻站立锻炼', click: () => this.callbacks.onStartMacro() },
      { type: 'separator' },
      { label: '暂停提醒 1 小时', click: () => this.callbacks.onPauseOneHour() },
      { label: dndManual ? '关闭免打扰' : '开启免打扰', click: () => this.callbacks.onToggleDnd() },
      { type: 'separator' },
      { label: '打开今日看板', click: () => this.callbacks.onOpenDashboard() },
      { label: '退出动弹动弹', click: () => this.callbacks.onQuit() }
    ]);
    this.tray.setContextMenu(menu);
  }

  public updateFromSnapshot(snap: SchedulerSnapshot): void {
    if (!this.tray) return;
    const paused =
      snap.phase === 'dnd-manual' ||
      snap.phase === 'paused-manual' ||
      snap.phase === 'after-hours' ||
      snap.phase === 'lunch-dnd' ||
      snap.phase === 'all-disabled';
    if (paused !== this.lastIconPaused) {
      this.lastIconPaused = paused;
      this.tray.setImage(this.loadTrayIcon(paused ? this.pausedIconPath : this.activeIconPath));
    }
    if (snap.dndManual !== this.lastDndManual) {
      this.lastDndManual = snap.dndManual;
      this.rebuildMenu(snap.dndManual);
    }

    const fmtMin = (sec: number) => `${Math.max(1, Math.ceil(sec / 60))} 分钟`;
    let tip = '动弹动弹';
    switch (snap.phase) {
      case 'startup-delay':
        tip = `动弹动弹 - 开机等待 ${fmtMin(snap.startupDelayRemainingSec)}`;
        break;
      case 'active': {
        const parts: string[] = [];
        if (snap.microEnabled) parts.push(`轻放松 ${fmtMin(snap.microRemainingSec)}`);
        if (snap.macroEnabled) parts.push(`站立锻炼 ${fmtMin(snap.macroRemainingSec)}`);
        tip = parts.length > 0 ? `动弹动弹 - ${parts.join(' / ')}` : '动弹动弹 - 定时提醒已关闭';
        break;
      }
      case 'all-disabled':
        tip = '动弹动弹 - 定时提醒已关闭';
        break;
      case 'idle-paused':
        tip = '动弹动弹 - 离开暂停中';
        break;
      case 'lunch-dnd':
        tip = '动弹动弹 - 午休免打扰';
        break;
      case 'after-hours':
        tip = '动弹动弹 - 当前为休息时间';
        break;
      case 'paused-manual':
        tip = `动弹动弹 - 已暂停 ${fmtMin(snap.manualPauseRemainingSec)}`;
        break;
      case 'dnd-manual':
        tip = '动弹动弹 - 免打扰模式';
        break;
      case 'meeting-defer':
        tip = '动弹动弹 - 会议避让中';
        break;
      case 'in-session':
        tip = '动弹动弹 - 运动进行中';
        break;
    }
    if (tip !== this.lastTip) {
      this.lastTip = tip;
      this.tray.setToolTip(tip);
    }
  }

  public destroy(): void {
    if (this.tray) {
      this.tray.destroy();
      this.tray = null;
    }
  }
}
