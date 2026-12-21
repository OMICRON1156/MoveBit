import { contextBridge, ipcRenderer } from 'electron';
import type {
  AppearanceConfig,
  ExerciseTier,
  HistoryRecord,
  OverlayLaunchPayload,
  SchedulerSnapshot,
  SettingsConfig,
  UpdateCheckResult
} from './sharedTypes';

function subscribe<T>(channel: string, cb: (payload: T) => void): () => void {
  const fn = (_e: Electron.IpcRendererEvent, payload: T) => cb(payload);
  ipcRenderer.on(channel, fn);
  return () => ipcRenderer.removeListener(channel, fn);
}

const api = {
  platform: process.platform,

  // Bootstrap & Config
  getBootstrap: () => ipcRenderer.invoke('app:bootstrap'),
  updateSettings: (patch: Partial<SettingsConfig>) => ipcRenderer.invoke('settings:update', patch),
  saveAppearance: (config: AppearanceConfig) => ipcRenderer.invoke('appearance:save', config),
  resetAppearance: () => ipcRenderer.invoke('appearance:reset'),
  openAppearanceFile: () => ipcRenderer.invoke('appearance:open-file'),
  openDataFolder: () => ipcRenderer.invoke('app:open-data-folder'),
  checkUpdate: (force = false) => ipcRenderer.invoke('app:check-update', { force }) as Promise<UpdateCheckResult>,
  openExternalUrl: (url: string) => ipcRenderer.invoke('app:open-external', url) as Promise<boolean>,

  // History
  getHistory: () => ipcRenderer.invoke('history:list') as Promise<HistoryRecord[]>,
  clearHistory: () => ipcRenderer.invoke('history:clear') as Promise<HistoryRecord[]>,

  // Workout / PreAlert / Scheduler Controls
  startWorkout: (tier: ExerciseTier, customExerciseIds?: string[]) =>
    ipcRenderer.invoke('workout:start', { tier, customExerciseIds }),
  previewPreAlert: (tier: ExerciseTier = 'micro') => ipcRenderer.invoke('prealert:preview', tier),
  preAlertStartNow: () => ipcRenderer.invoke('prealert:start-now'),
  preAlertSnooze: (minutes?: number) => ipcRenderer.invoke('prealert:snooze', minutes),
  getPreAlertPayload: () => ipcRenderer.invoke('prealert:payload'),
  getOverlayPayload: () => ipcRenderer.invoke('overlay:payload') as Promise<OverlayLaunchPayload | null>,
  finishOverlaySession: (record: Omit<HistoryRecord, 'id' | 'timestamp' | 'dateKey' | 'timeLabel'>) =>
    ipcRenderer.invoke('overlay:finish', record),
  snoozeOverlaySession: (tier: ExerciseTier, minutes?: number) =>
    ipcRenderer.invoke('overlay:snooze', { tier, minutes }),
  skipOverlaySession: (tier: ExerciseTier) => ipcRenderer.invoke('overlay:skip', tier),
  setOverlayMouseIgnore: (ignore: boolean) => ipcRenderer.invoke('overlay:set-mouse-ignore', ignore) as Promise<boolean>,
  pauseScheduler: (minutes: number) => ipcRenderer.invoke('scheduler:pause', minutes),
  toggleDnd: () => ipcRenderer.invoke('scheduler:toggle-dnd'),
  testNativeNotification: () => ipcRenderer.invoke('notifications:test') as Promise<{ ok: boolean; supported: boolean }>,
  openSystemNotificationSettings: () => ipcRenderer.invoke('notifications:open-system-settings') as Promise<boolean>,

  // Asset Paths for Offline MediaPipe
  getAssetPaths: () =>
    ipcRenderer.invoke('app:asset-paths') as Promise<{ wasmUrl: string; modelUrl: string; handModelUrl: string }>,

  // Subscriptions
  onAppearanceChanged: (cb: (cfg: AppearanceConfig) => void) => subscribe('appearance:changed', cb),
  onSettingsChanged: (cb: (cfg: SettingsConfig) => void) => subscribe('settings:changed', cb),
  onHistoryChanged: (cb: (records: HistoryRecord[]) => void) => subscribe('history:changed', cb),
  onSchedulerSnapshot: (cb: (snap: SchedulerSnapshot) => void) => subscribe('scheduler:snapshot', cb),
  onThemeSystemChanged: (cb: (info: { shouldUseDarkColors: boolean; systemAccentHex: string | null }) => void) =>
    subscribe('theme:system-changed', cb),
  onNavGoto: (cb: (page: string) => void) => subscribe('nav:goto', cb)
};

contextBridge.exposeInMainWorld('movebit', api);
