import type {
  AccentPresetKey,
  AppearanceConfig,
  ExerciseTier,
  HistoryRecord,
  OverlayLaunchPayload,
  SchedulerSnapshot,
  SettingsConfig
} from '../../electron/sharedTypes';

export {
  DEFAULT_APPEARANCE,
  DEFAULT_FIGURE_ACRYLIC,
  DEFAULT_SETTINGS,
  GITHUB_RELEASES_URL,
  GITHUB_REPO_URL,
  sanitizeAppearance,
  sanitizeSettings
} from '../../electron/sharedTypes';

export type {
  AccentPresetKey,
  AcrylicLayerConfig,
  AppearanceConfig,
  BodyPart,
  ExerciseOverride,
  ExerciseTier,
  FigureAcrylicConfig,
  HistoryRecord,
  HistoryStoreData,
  OverlayLaunchPayload,
  PrivacyMode,
  ReminderDeliveryMode,
  SchedulerPhase,
  SchedulerSnapshot,
  SessionStatus,
  SettingsConfig,
  SoundProfile,
  StrictnessLevel,
  ThemeAcrylicConfig,
  ThemeMode,
  UpdateCheckResult,
  WorkoutDisplayMode
} from '../../electron/sharedTypes';

export type ExerciseMode = 'reps' | 'hold';
export type TrackingMode = 'pose' | 'hand';

export interface ExerciseSplitStages {
  firstLabel: string;
  secondLabel: string;
  switchPrompt: string;
  switchVoice: string;
  transitionSec: number;
  phaseSync?: boolean;
}

export interface ExerciseDefinition {
  id: string;
  tier: ExerciseTier;
  part: import('../../electron/sharedTypes').BodyPart;
  name: string;
  mode: ExerciseMode;
  defaultTarget: number;
  defaultCountdownSec: number;
  unit: '次' | '秒' | '圈';
  met: number;
  estimatedSecPerSet: number;
  cue: string;
  requiresStanding: boolean;
  trackingMode?: TrackingMode;
  splitStages?: ExerciseSplitStages;
  occludedFriendly?: boolean;
}

export interface NormalizedLandmark {
  x: number;
  y: number;
  z?: number;
  visibility?: number;
}

export interface BootstrapPayload {
  appearance: AppearanceConfig;
  appearancePath: string;
  dataDir: string;
  settings: SettingsConfig;
  history: HistoryRecord[];
  scheduler: SchedulerSnapshot;
  shouldUseDarkColors: boolean;
  systemAccentHex: string | null;
  platform?: string;
  arch?: string;
  appVersion?: string;
  repoUrl?: string;
}

export interface MoveBitBridge {
  platform?: string;
  getBootstrap: () => Promise<BootstrapPayload>;
  updateSettings: (patch: Partial<SettingsConfig>) => Promise<SettingsConfig>;
  saveAppearance: (config: AppearanceConfig) => Promise<AppearanceConfig>;
  resetAppearance: () => Promise<AppearanceConfig>;
  openAppearanceFile: () => Promise<boolean>;
  openDataFolder: () => Promise<boolean>;
  checkUpdate: (force?: boolean) => Promise<import('../../electron/sharedTypes').UpdateCheckResult>;
  openExternalUrl: (url: string) => Promise<boolean>;
  getHistory: () => Promise<HistoryRecord[]>;
  clearHistory: () => Promise<HistoryRecord[]>;
  startWorkout: (tier: ExerciseTier, customExerciseIds?: string[]) => Promise<boolean>;
  previewPreAlert: (tier?: ExerciseTier) => Promise<boolean>;
  preAlertStartNow: () => Promise<boolean>;
  preAlertSnooze: (minutes?: number) => Promise<boolean>;
  getPreAlertPayload: () => Promise<{ tier: ExerciseTier; snoozeStreak: number } | null>;
  getOverlayPayload: () => Promise<OverlayLaunchPayload | null>;
  finishOverlaySession: (record: Omit<HistoryRecord, 'id' | 'timestamp' | 'dateKey' | 'timeLabel'>) => Promise<boolean>;
  snoozeOverlaySession: (tier: ExerciseTier, minutes?: number) => Promise<boolean>;
  skipOverlaySession: (tier: ExerciseTier) => Promise<boolean>;
  setOverlayMouseIgnore: (ignore: boolean) => Promise<boolean>;
  pauseScheduler: (minutes: number) => Promise<SchedulerSnapshot>;
  toggleDnd: () => Promise<boolean>;
  testNativeNotification: () => Promise<{ ok: boolean; supported: boolean }>;
  openSystemNotificationSettings: () => Promise<boolean>;
  getAssetPaths: () => Promise<{ wasmUrl: string; modelUrl: string; handModelUrl: string }>;
  onAppearanceChanged: (cb: (cfg: AppearanceConfig) => void) => () => void;
  onSettingsChanged: (cb: (cfg: SettingsConfig) => void) => () => void;
  onHistoryChanged: (cb: (records: HistoryRecord[]) => void) => () => void;
  onSchedulerSnapshot: (cb: (snap: SchedulerSnapshot) => void) => () => void;
  onThemeSystemChanged: (cb: (info: { shouldUseDarkColors: boolean; systemAccentHex: string | null }) => void) => () => void;
  onNavGoto: (cb: (page: string) => void) => () => void;
}

declare global {
  interface Window {
    movebit?: MoveBitBridge;
  }
}

export const ACCENT_PRESETS: Record<
  Exclude<AccentPresetKey, 'system'>,
  { name: string; light: string; dark: string; hoverLight: string; hoverDark: string }
> = {
  sapphire: { name: '晴空钴蓝', light: '#1B6FE0', dark: '#4E9DFF', hoverLight: '#155EC2', hoverDark: '#3A8DF5' },
  glacier: { name: '冰川青岚', light: '#148C68', dark: '#38C99B', hoverLight: '#0F7456', hoverDark: '#2AB88B' },
  iris: { name: '极光雾紫', light: '#6E46C8', dark: '#A986F7', hoverLight: '#5C38B0', hoverDark: '#9772EE' },
  rose: { name: '流光樱绯', light: '#CF4058', dark: '#F26D7D', hoverLight: '#B63249', hoverDark: '#E65A6C' },
  titanium: { name: '暮雾石墨', light: '#2C2F36', dark: '#D8DBE0', hoverLight: '#1F2228', hoverDark: '#C2C6CE' }
};
