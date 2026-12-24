import React from 'react';
import { resolveExercises, type ResolvedExercise } from '../../data/exerciseCatalog';
import type { ReminderDeliveryMode, SettingsConfig } from '../../types/models';

export interface RhythmDraft {
  microEnabled: boolean;
  microInterval: string;
  microDuration: string;
  macroEnabled: boolean;
  macroInterval: string;
  macroDuration: string;
  defaultSnooze: string;
  nudgeAfterSnoozes: string;
  restBetweenSec: string;
  dailyGoalMin: string;
}

export interface ScheduleDraft {
  startMonitorTime: string;
  endMonitorTime: string;
  startupDelayMin: string;
  activeTrackingOnly: boolean;
  idleResetMin: string;
  lunchDndEnabled: boolean;
  lunchStart: string;
  lunchEnd: string;
  nativeNotificationsEnabled: boolean;
  reminderDelivery: ReminderDeliveryMode;
  smartDndNativeToast: boolean;
  postMeetingBufferMin: string;
}

export interface LibraryDraft {
  mode: 'camera' | 'countdown';
  silentJumpMode: boolean;
  items: Record<string, { enabled: boolean; target: string }>;
}

export type FieldErrorMap = Record<string, string>;

export type ValidationOutcome<T> =
  | { ok: true; patch: T }
  | { ok: false; errors: FieldErrorMap; firstErrorKey: string; summary: string };

export function makeRhythmDraft(s: SettingsConfig): RhythmDraft {
  return {
    microEnabled: s.microEnabled,
    microInterval: String(s.microInterval),
    microDuration: String(s.microDuration),
    macroEnabled: s.macroEnabled,
    macroInterval: String(s.macroInterval),
    macroDuration: String(s.macroDuration),
    defaultSnooze: String(s.defaultSnooze),
    nudgeAfterSnoozes: String(s.nudgeAfterSnoozes),
    restBetweenSec: String(s.restBetweenSec),
    dailyGoalMin: String(s.dailyGoalMin)
  };
}

export function makeScheduleDraft(s: SettingsConfig): ScheduleDraft {
  return {
    startMonitorTime: s.startMonitorTime,
    endMonitorTime: s.endMonitorTime,
    startupDelayMin: String(s.startupDelayMin),
    activeTrackingOnly: s.activeTrackingOnly,
    idleResetMin: String(s.idleResetMin),
    lunchDndEnabled: s.lunchDndEnabled,
    lunchStart: s.lunchStart,
    lunchEnd: s.lunchEnd,
    nativeNotificationsEnabled: s.nativeNotificationsEnabled,
    reminderDelivery: s.reminderDelivery,
    smartDndNativeToast: s.smartDndNativeToast,
    postMeetingBufferMin: String(s.postMeetingBufferMin)
  };
}

export function makeLibraryDraft(s: SettingsConfig): LibraryDraft {
  const mode: 'camera' | 'countdown' = s.cameraEnabled === false ? 'countdown' : 'camera';
  const resolved = resolveExercises(s);
  const items: Record<string, { enabled: boolean; target: string }> = {};
  for (const ex of resolved) {
    items[ex.id] = {
      enabled: ex.enabled,
      target: String(mode === 'countdown' ? ex.countdownSec : ex.target)
    };
  }
  return {
    mode,
    silentJumpMode: s.silentJumpMode,
    items
  };
}

export function parseIntField(
  raw: string,
  min: number,
  max: number,
  label: string
): { ok: true; value: number } | { ok: false; error: string } {
  const trimmed = raw.trim();
  if (!trimmed || !/^\d+$/.test(trimmed)) {
    return { ok: false, error: `${label}请填写 ${min} 至 ${max} 的整数` };
  }
  const n = Number(trimmed);
  if (!Number.isSafeInteger(n) || n < min || n > max) {
    return { ok: false, error: `${label}请填写 ${min} 至 ${max} 的整数` };
  }
  return { ok: true, value: n };
}

export function parseTimeField(
  raw: string,
  label: string
): { ok: true; value: string; minutes: number } | { ok: false; error: string } {
  const normalized = raw.trim().replace(/：/g, ':');
  if (!normalized) return { ok: false, error: `${label}请按 HH:mm 格式填写（例如 08:30）` };
  const m = /^(\d{1,2}):(\d{2})$/.exec(normalized);
  if (!m) return { ok: false, error: `${label}请按 HH:mm 格式填写（例如 08:30）` };
  const hh = Number(m[1]);
  const mm = Number(m[2]);
  if (hh < 0 || hh > 23 || mm < 0 || mm > 59) {
    return { ok: false, error: `${label}请填写 00:00 至 23:59 之间的时间` };
  }
  return {
    ok: true,
    value: `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`,
    minutes: hh * 60 + mm
  };
}

export function validateRhythmDraft(
  draft: RhythmDraft,
  current: SettingsConfig
): ValidationOutcome<Partial<SettingsConfig>> {
  const errors: FieldErrorMap = {};

  const microInterval = draft.microEnabled
    ? parseIntField(draft.microInterval, 1, 200, '轻放松间隔')
    : ({ ok: true as const, value: current.microInterval });
  if (!microInterval.ok) errors.microInterval = microInterval.error;

  const microDuration = draft.microEnabled
    ? parseIntField(draft.microDuration, 1, 200, '轻放松时长')
    : ({ ok: true as const, value: current.microDuration });
  if (!microDuration.ok) errors.microDuration = microDuration.error;

  const macroInterval = draft.macroEnabled
    ? parseIntField(draft.macroInterval, 1, 200, '大锻炼间隔')
    : ({ ok: true as const, value: current.macroInterval });
  if (!macroInterval.ok) errors.macroInterval = macroInterval.error;

  const macroDuration = draft.macroEnabled
    ? parseIntField(draft.macroDuration, 1, 200, '大锻炼时长')
    : ({ ok: true as const, value: current.macroDuration });
  if (!macroDuration.ok) errors.macroDuration = macroDuration.error;

  if (
    draft.microEnabled &&
    draft.macroEnabled &&
    microInterval.ok &&
    macroInterval.ok &&
    macroInterval.value < microInterval.value
  ) {
    errors.macroInterval = '大锻炼间隔不能短于轻放松间隔';
  }

  const defaultSnooze = parseIntField(draft.defaultSnooze, 1, 200, '默认推迟时长');
  if (!defaultSnooze.ok) errors.defaultSnooze = defaultSnooze.error;

  const nudgeAfterSnoozes = parseIntField(draft.nudgeAfterSnoozes, 0, 200, '连续推迟提示次数');
  if (!nudgeAfterSnoozes.ok) errors.nudgeAfterSnoozes = nudgeAfterSnoozes.error;

  const restBetweenSec = parseIntField(draft.restBetweenSec, 0, 200, '动作间休息时长');
  if (!restBetweenSec.ok) errors.restBetweenSec = restBetweenSec.error;

  const dailyGoalMin = parseIntField(draft.dailyGoalMin, 1, 200, '每日目标时长');
  if (!dailyGoalMin.ok) errors.dailyGoalMin = dailyGoalMin.error;

  const keys = Object.keys(errors);
  if (keys.length > 0) {
    return { ok: false, errors, firstErrorKey: keys[0], summary: errors[keys[0]] };
  }

  return {
    ok: true,
    patch: {
      microEnabled: draft.microEnabled,
      microInterval: microInterval.ok ? microInterval.value : current.microInterval,
      microDuration: microDuration.ok ? microDuration.value : current.microDuration,
      macroEnabled: draft.macroEnabled,
      macroInterval: macroInterval.ok ? macroInterval.value : current.macroInterval,
      macroDuration: macroDuration.ok ? macroDuration.value : current.macroDuration,
      defaultSnooze: defaultSnooze.ok ? defaultSnooze.value : current.defaultSnooze,
      nudgeAfterSnoozes: nudgeAfterSnoozes.ok ? nudgeAfterSnoozes.value : current.nudgeAfterSnoozes,
      restBetweenSec: restBetweenSec.ok ? restBetweenSec.value : current.restBetweenSec,
      dailyGoalMin: dailyGoalMin.ok ? dailyGoalMin.value : current.dailyGoalMin
    }
  };
}

export function validateScheduleDraft(
  draft: ScheduleDraft,
  current: SettingsConfig
): ValidationOutcome<Partial<SettingsConfig>> {
  const errors: FieldErrorMap = {};

  const startT = parseTimeField(draft.startMonitorTime, '开始提醒时间');
  if (!startT.ok) errors.startMonitorTime = startT.error;

  const endT = parseTimeField(draft.endMonitorTime, '结束提醒时间');
  if (!endT.ok) errors.endMonitorTime = endT.error;

  const monitorRangeValid = startT.ok && endT.ok && endT.minutes > startT.minutes;
  if (startT.ok && endT.ok && endT.minutes <= startT.minutes) {
    errors.endMonitorTime = '结束提醒时间需晚于开始提醒时间';
  }

  const startupDelay = parseIntField(draft.startupDelayMin, 0, 200, '启动延迟缓冲');
  if (!startupDelay.ok) errors.startupDelayMin = startupDelay.error;

  const idleReset = draft.activeTrackingOnly
    ? parseIntField(draft.idleResetMin, 1, 200, '离开重置时长')
    : ({ ok: true as const, value: current.idleResetMin });
  if (!idleReset.ok) errors.idleResetMin = idleReset.error;

  let lunchStartVal = current.lunchStart;
  let lunchEndVal = current.lunchEnd;
  if (draft.lunchDndEnabled) {
    const ls = parseTimeField(draft.lunchStart, '午休开始时间');
    if (!ls.ok) errors.lunchStart = ls.error;

    const le = parseTimeField(draft.lunchEnd, '午休结束时间');
    if (!le.ok) errors.lunchEnd = le.error;

    if (ls.ok && le.ok) {
      if (le.minutes <= ls.minutes) {
        errors.lunchEnd = '午休结束时间需晚于午休开始时间';
      } else if (monitorRangeValid) {
        if (ls.minutes <= startT.minutes) {
          errors.lunchStart = '午休开始时间需晚于每日提醒开始时间';
        }
        if (le.minutes >= endT.minutes) {
          errors.lunchEnd = '午休结束时间需早于每日提醒结束时间';
        }
      }
      lunchStartVal = ls.value;
      lunchEndVal = le.value;
    }
  }

  const postBuf = draft.smartDndNativeToast
    ? parseIntField(draft.postMeetingBufferMin, 0, 200, '避让后缓冲时长')
    : ({ ok: true as const, value: current.postMeetingBufferMin });
  if (!postBuf.ok) errors.postMeetingBufferMin = postBuf.error;

  const keys = Object.keys(errors);
  if (keys.length > 0) {
    return { ok: false, errors, firstErrorKey: keys[0], summary: errors[keys[0]] };
  }

  return {
    ok: true,
    patch: {
      startMonitorTime: startT.ok ? startT.value : current.startMonitorTime,
      endMonitorTime: endT.ok ? endT.value : current.endMonitorTime,
      startupDelayMin: startupDelay.ok ? startupDelay.value : current.startupDelayMin,
      activeTrackingOnly: draft.activeTrackingOnly,
      idleResetMin: idleReset.ok ? idleReset.value : current.idleResetMin,
      lunchDndEnabled: draft.lunchDndEnabled,
      lunchStart: lunchStartVal,
      lunchEnd: lunchEndVal,
      nativeNotificationsEnabled: draft.nativeNotificationsEnabled,
      reminderDelivery: draft.reminderDelivery,
      smartDndNativeToast: draft.smartDndNativeToast,
      postMeetingBufferMin: postBuf.ok ? postBuf.value : current.postMeetingBufferMin
    }
  };
}

export function validateLibraryDraft(
  draft: LibraryDraft,
  resolved: ResolvedExercise[]
): ValidationOutcome<Partial<SettingsConfig>> {
  const errors: FieldErrorMap = {};
  const nextOverrides: SettingsConfig['exerciseOverrides'] = {};
  const isCountdown = draft.mode === 'countdown';

  for (const ex of resolved) {
    const fallbackVal = isCountdown ? ex.countdownSec : ex.target;
    const draftItem = draft.items[ex.id] || { enabled: ex.enabled, target: String(fallbackVal) };
    const fieldLabel = isCountdown ? `${ex.name}倒计时` : `${ex.name}单组数量`;
    const buildOverride = (enabled: boolean, val: number) => {
      if (isCountdown) {
        return ex.mode === 'hold'
          ? { enabled, target: val, countdownSec: val }
          : { enabled, target: ex.target, countdownSec: val };
      }
      return ex.mode === 'hold'
        ? { enabled, target: val, countdownSec: val }
        : { enabled, target: val, countdownSec: ex.countdownSec };
    };

    if (draftItem.enabled) {
      const parsed = parseIntField(draftItem.target, 1, 200, fieldLabel);
      if (!parsed.ok) {
        errors[ex.id] = parsed.error;
      } else {
        nextOverrides[ex.id] = buildOverride(true, parsed.value);
      }
    } else {
      const safeFallback = Math.max(1, Math.min(200, Math.round(fallbackVal)));
      const parsed = parseIntField(draftItem.target, 1, 200, fieldLabel);
      nextOverrides[ex.id] = buildOverride(false, parsed.ok ? parsed.value : safeFallback);
    }
  }

  const keys = Object.keys(errors);
  if (keys.length > 0) {
    return { ok: false, errors, firstErrorKey: keys[0], summary: errors[keys[0]] };
  }

  return {
    ok: true,
    patch: {
      silentJumpMode: draft.silentJumpMode,
      exerciseOverrides: nextOverrides
    }
  };
}

export function pickFirstError(errors: FieldErrorMap, keys: string[]): string | null {
  for (const k of keys) {
    if (errors[k]) return errors[k];
  }
  return null;
}

export const SettingRow: React.FC<{
  title: React.ReactNode;
  desc: string;
  wrap?: boolean;
  errorText?: string | null;
  children: React.ReactNode;
}> = ({ title, desc, wrap = false, errorText = null, children }) => (
  <div className={`set-row ${errorText ? 'has-error' : ''}`} style={wrap ? { flexWrap: 'wrap' } : undefined}>
    <div className="set-row-bg" data-g2="15" aria-hidden="true" />
    <div className="set-row-info">
      <strong>{title}</strong>
      <span>{desc}</span>
    </div>
    <div className="set-row-ctrl">{children}</div>
    {errorText && (
      <div className="field-inline-hint" role="alert">
        <span className="field-inline-dot" aria-hidden="true" />
        <span>{errorText}</span>
      </div>
    )}
  </div>
);

export const G2NumberBox: React.FC<{
  prefix?: string;
  suffix?: string;
  value: string;
  onChange: (next: string) => void;
  onBlur?: () => void;
  frozen: boolean;
  disabled?: boolean;
  invalid?: boolean;
  shaking?: boolean;
  fieldKey?: string;
  width?: number;
  ariaLabel: string;
}> = ({
  prefix,
  suffix,
  value,
  onChange,
  onBlur,
  frozen,
  disabled = false,
  invalid = false,
  shaking = false,
  fieldKey,
  width = 36,
  ariaLabel
}) => {
  const isLocked = frozen || disabled;
  return (
    <label
      className={`s-input-shell ${frozen ? 'locked' : ''} ${disabled ? 'disabled' : ''} ${invalid && !isLocked ? 'invalid' : ''} ${invalid && shaking && !isLocked ? 'shake' : ''}`}
      data-field-key={fieldKey}
      data-g2="10"
      data-g2-stroke={!isLocked ? (invalid ? 'var(--danger-stroke)' : 'var(--input-border)') : undefined}
    >
      {prefix && <span className="s-input-affix">{prefix}</span>}
      <input
        type="text"
        inputMode="decimal"
        className="s-input num-tab"
        style={{ width }}
        aria-label={ariaLabel}
        aria-invalid={invalid && !isLocked ? true : undefined}
        value={value}
        disabled={isLocked}
        onChange={(e) => onChange(e.target.value.slice(0, 8))}
        onBlur={onBlur}
      />
      {suffix && <span className="s-input-affix">{suffix}</span>}
    </label>
  );
};

export const G2TimeBox: React.FC<{
  prefix?: string;
  value: string;
  onChange: (next: string) => void;
  onBlur?: () => void;
  frozen: boolean;
  disabled?: boolean;
  invalid?: boolean;
  shaking?: boolean;
  fieldKey?: string;
  ariaLabel: string;
}> = ({ prefix, value, onChange, onBlur, frozen, disabled = false, invalid = false, shaking = false, fieldKey, ariaLabel }) => {
  const isLocked = frozen || disabled;
  return (
    <label
      className={`s-input-shell ${frozen ? 'locked' : ''} ${disabled ? 'disabled' : ''} ${invalid && !isLocked ? 'invalid' : ''} ${invalid && shaking && !isLocked ? 'shake' : ''}`}
      data-field-key={fieldKey}
      data-g2="10"
      data-g2-stroke={!isLocked ? (invalid ? 'var(--danger-stroke)' : 'var(--input-border)') : undefined}
    >
      {prefix && <span className="s-input-affix">{prefix}</span>}
      <input
        type="text"
        inputMode="numeric"
        className="s-input time num-tab"
        aria-label={ariaLabel}
        aria-invalid={invalid && !isLocked ? true : undefined}
        placeholder="08:30"
        maxLength={5}
        value={value}
        disabled={isLocked}
        onChange={(e) => onChange(e.target.value.replace(/[^\d:：]/g, '').replace(/：/g, ':').slice(0, 5))}
        onBlur={onBlur}
      />
    </label>
  );
};
