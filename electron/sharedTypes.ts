export const GITHUB_REPO_URL = 'https://github.com/OMICRON1156/MoveBit';
export const GITHUB_RELEASES_URL = 'https://github.com/OMICRON1156/MoveBit/releases';

export interface UpdateCheckResult {
  status: 'up-to-date' | 'update-available' | 'error';
  currentVersion: string;
  latestVersion: string | null;
  releaseUrl: string;
  recommendedAssetName: string | null;
  publishedAt: string | null;
  checkedAt: number;
  fromCache: boolean;
  errorReason?: string;
}

export type ThemeMode = 'system' | 'light' | 'dark';
export type AccentPresetKey = 'sapphire' | 'glacier' | 'iris' | 'rose' | 'titanium' | 'system';
export type ExerciseTier = 'micro' | 'macro';
export type BodyPart = '颈部' | '肩背' | '上肢' | '手部' | '下肢' | '有氧';
export type PrivacyMode = 'live' | 'blur' | 'stick';
export type WorkoutDisplayMode = 'fullscreen' | 'windowed' | 'hud-only';
export type StrictnessLevel = 'gentle' | 'standard' | 'strict';
export type SessionStatus = 'done' | 'partial' | 'snoozed' | 'skipped';
export type ReminderDeliveryMode = 'native-then-overlay' | 'native-only' | 'card-then-overlay';
export type SoundProfile = 'marimba' | 'crystal' | 'kalimba';

export interface AcrylicLayerConfig {
  tintColor: string;
  tintOpacity: number;
  luminosityOpacity: number;
  noiseOpacity: number;
  cardOpacity: number;
}

export interface ThemeAcrylicConfig {
  mainWindow: AcrylicLayerConfig;
  fullscreenOverlay: AcrylicLayerConfig;
}

export interface FigureAcrylicConfig {
  colorMode: 'theme' | 'custom';
  customColor: string;
  handColorMode?: 'apricot' | 'theme';
  headOpacity: number;
  torsoOpacity: number;
  limbsOpacity: number;
  propsOpacity: number;
}

export interface AppearanceConfig {
  themeMode: ThemeMode;
  accentPreset: AccentPresetKey;
  customAccentHex: string;
  figureAcrylic: FigureAcrylicConfig;
  acrylic: {
    light: ThemeAcrylicConfig;
    dark: ThemeAcrylicConfig;
  };
}

export interface ExerciseOverride {
  enabled?: boolean;
  target?: number;
  countdownSec?: number;
}

export interface SettingsConfig {
  onboardingDone: boolean;
  microEnabled: boolean;
  microInterval: number;
  microDuration: number;
  macroEnabled: boolean;
  macroInterval: number;
  macroDuration: number;
  defaultSnooze: number;
  nudgeAfterSnoozes: number;
  restBetweenSec: number;
  dailyGoalMin: number;

  startupDelayMin: number;
  startMonitorTime: string;
  endMonitorTime: string;
  activeTrackingOnly: boolean;
  idleResetMin: number;
  lunchDndEnabled: boolean;
  lunchStart: string;
  lunchEnd: string;
  nativeNotificationsEnabled: boolean;
  reminderDelivery: ReminderDeliveryMode;
  smartDndNativeToast: boolean;
  postMeetingBufferMin: number;

  silentJumpMode: boolean;
  exerciseOverrides: Record<string, ExerciseOverride>;

  cameraEnabled: boolean;
  cameraId: string;
  defaultPrivacy: PrivacyMode;
  workoutDisplayMode: WorkoutDisplayMode;
  strictness: StrictnessLevel;
  noCamFallback: boolean;
  soundEnabled: boolean;
  soundProfile: SoundProfile;
  voiceEnabled: boolean;

  autoStart: boolean;
  closeToTray: boolean;
  weightKg: number;
}

export interface HistoryRecord {
  id: string;
  timestamp: number;
  dateKey: string; // YYYY-MM-DD
  timeLabel: string; // HH:mm
  tier: ExerciseTier;
  status: SessionStatus;
  title: string;
  detail: string;
  durationSec: number;
  completedReps: number;
  estimatedKcal: number;
  bodyParts: Partial<Record<BodyPart, number>>;
}

export interface HistoryStoreData {
  records: HistoryRecord[];
}

export type SchedulerPhase =
  | 'startup-delay'
  | 'active'
  | 'idle-paused'
  | 'lunch-dnd'
  | 'after-hours'
  | 'paused-manual'
  | 'dnd-manual'
  | 'meeting-defer'
  | 'in-session'
  | 'all-disabled';

export interface SchedulerSnapshot {
  phase: SchedulerPhase;
  microEnabled: boolean;
  macroEnabled: boolean;
  microRemainingSec: number;
  macroRemainingSec: number;
  startupDelayRemainingSec: number;
  manualPauseRemainingSec: number;
  postMeetingBufferSec: number;
  snoozeStreak: number;
  dndManual: boolean;
  isUserActive: boolean;
  pendingTier: ExerciseTier | null;
}

export interface OverlayLaunchPayload {
  tier: ExerciseTier;
  customExerciseIds?: string[];
  snoozeStreak: number;
  autoStarted: boolean;
}

export const DEFAULT_FIGURE_ACRYLIC: FigureAcrylicConfig = {
  colorMode: 'theme',
  customColor: '#F26D7D',
  handColorMode: 'apricot',
  headOpacity: 0.35,
  torsoOpacity: 0.72,
  limbsOpacity: 0.48,
  propsOpacity: 0.28
};

export const DEFAULT_APPEARANCE: AppearanceConfig = {
  themeMode: 'dark',
  accentPreset: 'rose',
  customAccentHex: '#F26D7D',
  figureAcrylic: { ...DEFAULT_FIGURE_ACRYLIC },
  acrylic: {
    light: {
      mainWindow: {
        tintColor: '#E5E2DA',
        tintOpacity: 0.10,
        luminosityOpacity: 0.50,
        noiseOpacity: 0,
        cardOpacity: 0.30
      },
      fullscreenOverlay: {
        tintColor: '#F3F6FA',
        tintOpacity: 0.80,
        luminosityOpacity: 0.58,
        noiseOpacity: 0,
        cardOpacity: 0.80
      }
    },
    dark: {
      mainWindow: {
        tintColor: '#11131A',
        tintOpacity: 0.10,
        luminosityOpacity: 0.48,
        noiseOpacity: 0,
        cardOpacity: 0.30
      },
      fullscreenOverlay: {
        tintColor: '#13171E',
        tintOpacity: 0.80,
        luminosityOpacity: 0.55,
        noiseOpacity: 0,
        cardOpacity: 0.76
      }
    }
  }
};

export const DEFAULT_SETTINGS: SettingsConfig = {
  onboardingDone: false,
  microEnabled: true,
  microInterval: 20,
  microDuration: 3,
  macroEnabled: true,
  macroInterval: 60,
  macroDuration: 10,
  defaultSnooze: 10,
  nudgeAfterSnoozes: 2,
  restBetweenSec: 8,
  dailyGoalMin: 20,

  startupDelayMin: 30,
  startMonitorTime: '08:30',
  endMonitorTime: '20:00',
  activeTrackingOnly: true,
  idleResetMin: 5,
  lunchDndEnabled: true,
  lunchStart: '12:00',
  lunchEnd: '13:30',
  nativeNotificationsEnabled: true,
  reminderDelivery: 'native-then-overlay',
  smartDndNativeToast: true,
  postMeetingBufferMin: 3,

  silentJumpMode: true,
  exerciseOverrides: {},

  cameraEnabled: true,
  cameraId: '',
  defaultPrivacy: 'live',
  workoutDisplayMode: 'fullscreen',
  strictness: 'gentle',
  noCamFallback: true,
  soundEnabled: true,
  soundProfile: 'marimba',
  voiceEnabled: false,

  autoStart: false,
  closeToTray: true,
  weightKg: 65
};

function clamp(val: unknown, min: number, max: number, fallback: number): number {
  const n = typeof val === 'number' && Number.isFinite(val) ? val : fallback;
  return Math.max(min, Math.min(max, n));
}

function clampInt(val: unknown, min: number, max: number, fallback: number): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) return fallback;
  return Math.max(min, Math.min(max, Math.round(val)));
}

function validHex(val: unknown, fallback: string): string {
  return typeof val === 'string' && /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(val.trim())
    ? val.trim()
    : fallback;
}

function validHHmm(val: unknown, fallback: string): string {
  if (typeof val !== 'string') return fallback;
  const m = /^(\d{1,2}):(\d{2})$/.exec(val.trim());
  if (!m) return fallback;
  const hh = Number(m[1]);
  const mm = Number(m[2]);
  if (hh < 0 || hh > 23 || mm < 0 || mm > 59) return fallback;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

function sanitizeLayer(
  raw: Partial<AcrylicLayerConfig> | undefined,
  def: AcrylicLayerConfig,
  bounds: { tintMin: number; tintMax: number; cardMin: number; cardMax: number }
): AcrylicLayerConfig {
  return {
    tintColor: validHex(raw?.tintColor, def.tintColor),
    tintOpacity: clamp(raw?.tintOpacity, bounds.tintMin, bounds.tintMax, def.tintOpacity),
    luminosityOpacity: clamp(raw?.luminosityOpacity, 0.0, 0.95, def.luminosityOpacity),
    // Pure native Win11 DWM Acrylic provides its own authentic frosting (no artificial CSS noise layer)
    noiseOpacity: 0,
    cardOpacity: clamp(raw?.cardOpacity, bounds.cardMin, bounds.cardMax, def.cardOpacity)
  };
}

export function sanitizeAppearance(raw: unknown): AppearanceConfig {
  const obj = (raw && typeof raw === 'object' ? raw : {}) as Partial<AppearanceConfig>;
  const validModes: ThemeMode[] = ['system', 'light', 'dark'];
  const validPresets: AccentPresetKey[] = ['sapphire', 'glacier', 'iris', 'rose', 'titanium', 'system'];
  const legacyMap: Record<string, AccentPresetKey> = {
    'sage-teal': 'sapphire',
    'fluent-blue': 'sapphire',
    apricot: 'rose',
    lavender: 'iris',
    forest: 'glacier'
  };
  const rawPreset = typeof obj.accentPreset === 'string' ? obj.accentPreset : '';
  const resolvedPreset: AccentPresetKey = validPresets.includes(rawPreset as AccentPresetKey)
    ? (rawPreset as AccentPresetKey)
    : legacyMap[rawPreset] || DEFAULT_APPEARANCE.accentPreset;
  const mainBounds = { tintMin: 0.10, tintMax: 0.80, cardMin: 0.30, cardMax: 1.00 };
  const overlayBounds = { tintMin: 0.30, tintMax: 0.90, cardMin: 0.30, cardMax: 1.00 };
  const rawFig = (obj.figureAcrylic && typeof obj.figureAcrylic === 'object'
    ? obj.figureAcrylic
    : {}) as Partial<FigureAcrylicConfig>;
  const figureAcrylic: FigureAcrylicConfig = {
    colorMode: rawFig.colorMode === 'custom' ? 'custom' : 'theme',
    customColor: validHex(rawFig.customColor, DEFAULT_FIGURE_ACRYLIC.customColor),
    handColorMode: rawFig.handColorMode === 'theme' ? 'theme' : 'apricot',
    headOpacity: clamp(rawFig.headOpacity, 0.15, 0.95, DEFAULT_FIGURE_ACRYLIC.headOpacity),
    torsoOpacity: clamp(rawFig.torsoOpacity, 0.15, 0.95, DEFAULT_FIGURE_ACRYLIC.torsoOpacity),
    limbsOpacity: clamp(rawFig.limbsOpacity, 0.15, 0.95, DEFAULT_FIGURE_ACRYLIC.limbsOpacity),
    propsOpacity: clamp(rawFig.propsOpacity, 0.10, 0.85, DEFAULT_FIGURE_ACRYLIC.propsOpacity)
  };
  return {
    themeMode: validModes.includes(obj.themeMode as ThemeMode) ? (obj.themeMode as ThemeMode) : DEFAULT_APPEARANCE.themeMode,
    accentPreset: resolvedPreset,
    customAccentHex: validHex(obj.customAccentHex, DEFAULT_APPEARANCE.customAccentHex),
    figureAcrylic,
    acrylic: {
      light: {
        mainWindow: sanitizeLayer(obj.acrylic?.light?.mainWindow, DEFAULT_APPEARANCE.acrylic.light.mainWindow, mainBounds),
        fullscreenOverlay: sanitizeLayer(
          obj.acrylic?.light?.fullscreenOverlay,
          DEFAULT_APPEARANCE.acrylic.light.fullscreenOverlay,
          overlayBounds
        )
      },
      dark: {
        mainWindow: sanitizeLayer(obj.acrylic?.dark?.mainWindow, DEFAULT_APPEARANCE.acrylic.dark.mainWindow, mainBounds),
        fullscreenOverlay: sanitizeLayer(
          obj.acrylic?.dark?.fullscreenOverlay,
          DEFAULT_APPEARANCE.acrylic.dark.fullscreenOverlay,
          overlayBounds
        )
      }
    }
  };
}

export function sanitizeSettings(raw: unknown): SettingsConfig {
  const obj = (raw && typeof raw === 'object' ? raw : {}) as Partial<SettingsConfig>;
  const validDelivery: ReminderDeliveryMode[] = ['native-then-overlay', 'native-only', 'card-then-overlay'];
  const validSound: SoundProfile[] = ['marimba', 'crystal', 'kalimba'];
  const validDisplay: WorkoutDisplayMode[] = ['fullscreen', 'windowed', 'hud-only'];

  const startMonitorTime = validHHmm(obj.startMonitorTime, DEFAULT_SETTINGS.startMonitorTime);
  const rawEndMonitorTime = validHHmm(obj.endMonitorTime, DEFAULT_SETTINGS.endMonitorTime);
  const toMin = (hhmm: string) => {
    const [h, m] = hhmm.split(':').map(Number);
    return h * 60 + m;
  };
  const endMonitorTime =
    toMin(rawEndMonitorTime) > toMin(startMonitorTime)
      ? rawEndMonitorTime
      : toMin(DEFAULT_SETTINGS.endMonitorTime) > toMin(startMonitorTime)
        ? DEFAULT_SETTINGS.endMonitorTime
        : '23:59';

  const rawLunchStart = validHHmm(obj.lunchStart, DEFAULT_SETTINGS.lunchStart);
  const rawLunchEnd = validHHmm(obj.lunchEnd, DEFAULT_SETTINGS.lunchEnd);
  const lunchValid = toMin(rawLunchEnd) > toMin(rawLunchStart);
  const lunchStart = lunchValid ? rawLunchStart : DEFAULT_SETTINGS.lunchStart;
  const lunchEnd = lunchValid ? rawLunchEnd : DEFAULT_SETTINGS.lunchEnd;

  const cleanOverrides: Record<string, ExerciseOverride> = {};
  if (obj.exerciseOverrides && typeof obj.exerciseOverrides === 'object') {
    for (const [id, ov] of Object.entries(obj.exerciseOverrides)) {
      if (!ov || typeof ov !== 'object') continue;
      cleanOverrides[id] = {
        ...(typeof ov.enabled === 'boolean' ? { enabled: ov.enabled } : {}),
        ...(typeof ov.target === 'number' && Number.isFinite(ov.target)
          ? { target: clamp(Math.round(ov.target), 1, 200, 10) }
          : {}),
        ...(typeof ov.countdownSec === 'number' && Number.isFinite(ov.countdownSec)
          ? { countdownSec: clamp(Math.round(ov.countdownSec), 1, 200, 30) }
          : {})
      };
    }
  }

  return {
    ...DEFAULT_SETTINGS,
    ...obj,
    microEnabled: typeof obj.microEnabled === 'boolean' ? obj.microEnabled : DEFAULT_SETTINGS.microEnabled,
    macroEnabled: typeof obj.macroEnabled === 'boolean' ? obj.macroEnabled : DEFAULT_SETTINGS.macroEnabled,
    microInterval: clampInt(obj.microInterval, 1, 200, DEFAULT_SETTINGS.microInterval),
    microDuration: clampInt(obj.microDuration, 1, 200, DEFAULT_SETTINGS.microDuration),
    macroInterval: clampInt(obj.macroInterval, 1, 200, DEFAULT_SETTINGS.macroInterval),
    macroDuration: clampInt(obj.macroDuration, 1, 200, DEFAULT_SETTINGS.macroDuration),
    defaultSnooze: clampInt(obj.defaultSnooze, 1, 200, DEFAULT_SETTINGS.defaultSnooze),
    nudgeAfterSnoozes: clampInt(obj.nudgeAfterSnoozes, 0, 200, DEFAULT_SETTINGS.nudgeAfterSnoozes),
    restBetweenSec: clampInt(obj.restBetweenSec, 0, 200, DEFAULT_SETTINGS.restBetweenSec),
    dailyGoalMin: clampInt(obj.dailyGoalMin, 1, 200, DEFAULT_SETTINGS.dailyGoalMin),
    startupDelayMin: clampInt(obj.startupDelayMin, 0, 200, DEFAULT_SETTINGS.startupDelayMin),
    startMonitorTime,
    endMonitorTime,
    lunchStart,
    lunchEnd,
    idleResetMin: clampInt(obj.idleResetMin, 1, 200, DEFAULT_SETTINGS.idleResetMin),
    postMeetingBufferMin: clampInt(obj.postMeetingBufferMin, 0, 200, DEFAULT_SETTINGS.postMeetingBufferMin),
    weightKg: clampInt(obj.weightKg, 30, 200, DEFAULT_SETTINGS.weightKg),
    cameraEnabled: typeof obj.cameraEnabled === 'boolean' ? obj.cameraEnabled : DEFAULT_SETTINGS.cameraEnabled,
    nativeNotificationsEnabled:
      typeof obj.nativeNotificationsEnabled === 'boolean'
        ? obj.nativeNotificationsEnabled
        : DEFAULT_SETTINGS.nativeNotificationsEnabled,
    reminderDelivery: validDelivery.includes(obj.reminderDelivery as ReminderDeliveryMode)
      ? (obj.reminderDelivery as ReminderDeliveryMode)
      : DEFAULT_SETTINGS.reminderDelivery,
    soundProfile: validSound.includes(obj.soundProfile as SoundProfile)
      ? (obj.soundProfile as SoundProfile)
      : DEFAULT_SETTINGS.soundProfile,
    workoutDisplayMode: validDisplay.includes(obj.workoutDisplayMode as WorkoutDisplayMode)
      ? (obj.workoutDisplayMode as WorkoutDisplayMode)
      : DEFAULT_SETTINGS.workoutDisplayMode,
    exerciseOverrides: cleanOverrides
  };
}
