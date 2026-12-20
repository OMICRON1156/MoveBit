import React from 'react';
import { resolveExercises } from '../../data/exerciseCatalog';
import type { ReminderDeliveryMode, SettingsConfig } from '../../types/models';

export interface RhythmDraft {
  microInterval: string;
  microDuration: string;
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
  silentJumpMode: boolean;
  items: Record<string, { enabled: boolean; target: string }>;
}

export function makeRhythmDraft(s: SettingsConfig): RhythmDraft {
  return {
    microInterval: String(s.microInterval),
    microDuration: String(s.microDuration),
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
  const resolved = resolveExercises(s);
  const items: Record<string, { enabled: boolean; target: string }> = {};
  for (const ex of resolved) {
    items[ex.id] = { enabled: ex.enabled, target: String(ex.target) };
  }
  return {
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
  if (!/^\d+$/.test(trimmed)) return { ok: false, error: `${label}请填写有效整数` };
  const n = Number(trimmed);
  if (!Number.isInteger(n) || n < min || n > max) {
    return { ok: false, error: `${label}需在 ${min} 至 ${max} 之间` };
  }
  return { ok: true, value: n };
}

export function parseTimeField(
  raw: string,
  label: string
): { ok: true; value: string; minutes: number } | { ok: false; error: string } {
  const normalized = raw.trim().replace('：', ':');
  const m = /^(\d{1,2}):(\d{2})$/.exec(normalized);
  if (!m) return { ok: false, error: `${label}格式应为 HH:mm（例如 08:30）` };
  const hh = Number(m[1]);
  const mm = Number(m[2]);
  if (hh < 0 || hh > 23 || mm < 0 || mm > 59) {
    return { ok: false, error: `${label}时间超出 00:00 至 23:59 范围` };
  }
  return {
    ok: true,
    value: `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`,
    minutes: hh * 60 + mm
  };
}

export const SettingRow: React.FC<{
  title: string;
  desc: string;
  wrap?: boolean;
  children: React.ReactNode;
}> = ({ title, desc, wrap = false, children }) => (
  <div className="set-row" style={wrap ? { flexWrap: 'wrap' } : undefined}>
    <div className="set-row-bg" data-g2="15" aria-hidden="true" />
    <div className="set-row-info">
      <strong>{title}</strong>
      <span>{desc}</span>
    </div>
    <div className="set-row-ctrl">{children}</div>
  </div>
);

export const G2NumberBox: React.FC<{
  prefix?: string;
  suffix?: string;
  value: string;
  onChange: (next: string) => void;
  frozen: boolean;
  disabled?: boolean;
  width?: number;
  ariaLabel: string;
}> = ({ prefix, suffix, value, onChange, frozen, disabled = false, width = 36, ariaLabel }) => {
  const isLocked = frozen || disabled;
  return (
    <label
      className={`s-input-shell ${frozen ? 'locked' : ''} ${disabled ? 'disabled' : ''}`}
      data-g2="10"
      data-g2-stroke={!isLocked ? 'var(--input-border)' : undefined}
    >
      {prefix && <span className="s-input-affix">{prefix}</span>}
      <input
        type="text"
        inputMode="numeric"
        className="s-input num-tab"
        style={{ width }}
        aria-label={ariaLabel}
        value={value}
        disabled={isLocked}
        onChange={(e) => onChange(e.target.value.replace(/[^\d]/g, '').slice(0, 4))}
      />
      {suffix && <span className="s-input-affix">{suffix}</span>}
    </label>
  );
};

export const G2TimeBox: React.FC<{
  prefix?: string;
  value: string;
  onChange: (next: string) => void;
  frozen: boolean;
  disabled?: boolean;
  ariaLabel: string;
}> = ({ prefix, value, onChange, frozen, disabled = false, ariaLabel }) => {
  const isLocked = frozen || disabled;
  return (
    <label
      className={`s-input-shell ${frozen ? 'locked' : ''} ${disabled ? 'disabled' : ''}`}
      data-g2="10"
      data-g2-stroke={!isLocked ? 'var(--input-border)' : undefined}
    >
      {prefix && <span className="s-input-affix">{prefix}</span>}
      <input
        type="text"
        inputMode="numeric"
        className="s-input time num-tab"
        aria-label={ariaLabel}
        placeholder="08:30"
        maxLength={5}
        value={value}
        disabled={isLocked}
        onChange={(e) => onChange(e.target.value.replace(/[^\d:：]/g, '').replace('：', ':').slice(0, 5))}
      />
    </label>
  );
};
