import type { ExerciseTier, SchedulerPhase, SchedulerSnapshot, SettingsConfig } from './sharedTypes';
import type { DndCheckResult } from './platform/types';

export interface SchedulerCallbacks {
  onTriggerBreak: (tier: ExerciseTier, snoozeStreak: number) => void;
  onDndDefer: (tier: ExerciseTier, reason: 'camera' | 'fullscreen') => void;
  onSnapshot?: (snapshot: SchedulerSnapshot) => void;
}

export function parseTimeToMinutes(hhmm: string, fallbackMin: number): number {
  const m = /^(\d{1,2}):(\d{2})$/.exec((hhmm || '').trim());
  if (!m) return fallbackMin;
  const hh = Number(m[1]);
  const mm = Number(m[2]);
  if (hh < 0 || hh > 23 || mm < 0 || mm > 59) return fallbackMin;
  return hh * 60 + mm;
}

export function formatDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export class BreakScheduler {
  private settings: SettingsConfig;
  private callbacks: SchedulerCallbacks;

  private phase: SchedulerPhase = 'active';
  private microRemainingSec: number;
  private macroRemainingSec: number;
  private startupDelayRemainingSec: number;
  private manualPauseRemainingSec = 0;
  private postMeetingBufferSec = 0;
  private snoozeStreak = 0;
  private dndManual = false;
  private isLocked = false;
  private inSession = false;
  private wasIdleResetTriggered = false;
  private pendingTier: ExerciseTier | null = null;
  private lastDndNotifiedReason: 'none' | 'camera' | 'fullscreen' = 'none';
  private lastDateKey: string;
  private isUserActive = true;

  constructor(settings: SettingsConfig, callbacks: SchedulerCallbacks, now: Date = new Date()) {
    this.settings = settings;
    this.callbacks = callbacks;
    this.microRemainingSec = settings.microInterval * 60;
    this.macroRemainingSec = settings.macroInterval * 60;
    this.startupDelayRemainingSec = settings.startupDelayMin * 60;
    this.lastDateKey = formatDateKey(now);
    this.phase =
      !settings.microEnabled && !settings.macroEnabled
        ? 'all-disabled'
        : this.startupDelayRemainingSec > 0
          ? 'startup-delay'
          : 'active';
  }

  public updateSettings(next: SettingsConfig): void {
    const prev = this.settings;
    this.settings = next;
    if (!next.microEnabled && this.pendingTier === 'micro') {
      this.pendingTier = null;
      this.postMeetingBufferSec = 0;
      this.lastDndNotifiedReason = 'none';
    }
    if (!next.macroEnabled && this.pendingTier === 'macro') {
      this.pendingTier = null;
      this.postMeetingBufferSec = 0;
      this.lastDndNotifiedReason = 'none';
    }
    if (!prev.microEnabled && next.microEnabled) {
      this.microRemainingSec = next.microInterval * 60;
    } else if (prev.microInterval !== next.microInterval) {
      this.microRemainingSec = Math.min(this.microRemainingSec, next.microInterval * 60);
      if (this.microRemainingSec <= 0) this.microRemainingSec = next.microInterval * 60;
    }
    if (!prev.macroEnabled && next.macroEnabled) {
      this.macroRemainingSec = next.macroInterval * 60;
    } else if (prev.macroInterval !== next.macroInterval) {
      this.macroRemainingSec = Math.min(this.macroRemainingSec, next.macroInterval * 60);
      if (this.macroRemainingSec <= 0) this.macroRemainingSec = next.macroInterval * 60;
    }
    if (prev.startupDelayMin !== next.startupDelayMin && this.phase === 'startup-delay') {
      this.startupDelayRemainingSec = Math.min(this.startupDelayRemainingSec, next.startupDelayMin * 60);
      if (this.startupDelayRemainingSec <= 0) this.phase = 'active';
    }
    if (!this.inSession) {
      if (!next.microEnabled && !next.macroEnabled) {
        this.pendingTier = null;
        this.postMeetingBufferSec = 0;
        this.phase = 'all-disabled';
      } else if (this.phase === 'all-disabled') {
        this.phase = this.startupDelayRemainingSec > 0 ? 'startup-delay' : 'active';
      }
    }
    this.emitSnapshot();
  }

  public setScreenLocked(locked: boolean): void {
    this.isLocked = locked;
    if (locked) {
      this.wasIdleResetTriggered = true;
    } else if (this.wasIdleResetTriggered) {
      this.resetCycles();
      this.wasIdleResetTriggered = false;
    }
    this.emitSnapshot();
  }

  public setInSession(active: boolean): void {
    this.inSession = active;
    if (active) {
      this.startupDelayRemainingSec = 0;
      this.pendingTier = null;
      this.postMeetingBufferSec = 0;
      this.lastDndNotifiedReason = 'none';
      this.phase = 'in-session';
    } else {
      this.phase = !this.settings.microEnabled && !this.settings.macroEnabled ? 'all-disabled' : 'active';
    }
    this.emitSnapshot();
  }

  public completeSession(tier: ExerciseTier, countedValid: boolean): void {
    this.inSession = false;
    this.pendingTier = null;
    this.postMeetingBufferSec = 0;
    this.lastDndNotifiedReason = 'none';
    if (countedValid) {
      this.snoozeStreak = 0;
    }
    if (tier === 'macro') {
      this.macroRemainingSec = this.settings.macroInterval * 60;
      this.microRemainingSec = this.settings.microInterval * 60;
    } else {
      this.microRemainingSec = this.settings.microInterval * 60;
    }
    this.phase = !this.settings.microEnabled && !this.settings.macroEnabled ? 'all-disabled' : 'active';
    this.emitSnapshot();
  }

  public snooze(tier: ExerciseTier, minutes?: number): void {
    const mins = minutes && minutes > 0 ? minutes : this.settings.defaultSnooze;
    this.inSession = false;
    this.pendingTier = null;
    this.postMeetingBufferSec = 0;
    this.snoozeStreak += 1;
    const sec = mins * 60;
    if (tier === 'macro') {
      this.macroRemainingSec = sec;
      // Avoid a micro break firing before the snoozed macro break when micro is enabled
      if (this.settings.microEnabled && this.microRemainingSec < sec) {
        this.microRemainingSec = sec + this.settings.microInterval * 60;
      }
    } else {
      this.microRemainingSec = sec;
    }
    this.phase = !this.settings.microEnabled && !this.settings.macroEnabled ? 'all-disabled' : 'active';
    this.emitSnapshot();
  }

  public skipBreak(tier: ExerciseTier): void {
    this.inSession = false;
    this.pendingTier = null;
    this.postMeetingBufferSec = 0;
    if (tier === 'macro') {
      this.macroRemainingSec = this.settings.macroInterval * 60;
      this.microRemainingSec = this.settings.microInterval * 60;
    } else {
      this.microRemainingSec = this.settings.microInterval * 60;
    }
    this.phase = !this.settings.microEnabled && !this.settings.macroEnabled ? 'all-disabled' : 'active';
    this.emitSnapshot();
  }

  public pauseForMinutes(minutes: number): void {
    this.manualPauseRemainingSec = Math.max(0, Math.round(minutes * 60));
    this.emitSnapshot();
  }

  public toggleManualDnd(): boolean {
    this.dndManual = !this.dndManual;
    this.emitSnapshot();
    return this.dndManual;
  }

  public resetCycles(): void {
    this.microRemainingSec = this.settings.microInterval * 60;
    this.macroRemainingSec = this.settings.macroInterval * 60;
    this.pendingTier = null;
    this.postMeetingBufferSec = 0;
    this.lastDndNotifiedReason = 'none';
  }

  public getSnapshot(): SchedulerSnapshot {
    return {
      phase: this.phase,
      microEnabled: this.settings.microEnabled,
      macroEnabled: this.settings.macroEnabled,
      microRemainingSec: Math.max(0, Math.ceil(this.microRemainingSec)),
      macroRemainingSec: Math.max(0, Math.ceil(this.macroRemainingSec)),
      startupDelayRemainingSec: Math.max(0, Math.ceil(this.startupDelayRemainingSec)),
      manualPauseRemainingSec: Math.max(0, Math.ceil(this.manualPauseRemainingSec)),
      postMeetingBufferSec: Math.max(0, Math.ceil(this.postMeetingBufferSec)),
      snoozeStreak: this.snoozeStreak,
      dndManual: this.dndManual,
      isUserActive: this.isUserActive,
      pendingTier: this.pendingTier
    };
  }

  private emitSnapshot(): void {
    this.callbacks.onSnapshot?.(this.getSnapshot());
  }

  private isInLunchWindow(now: Date): boolean {
    if (!this.settings.lunchDndEnabled) return false;
    const curMin = now.getHours() * 60 + now.getMinutes();
    const start = parseTimeToMinutes(this.settings.lunchStart, 12 * 60);
    const end = parseTimeToMinutes(this.settings.lunchEnd, 13 * 60 + 30);
    return curMin >= start && curMin < end;
  }

  private isOutsideMonitoringHours(now: Date): boolean {
    const curMin = now.getHours() * 60 + now.getMinutes();
    const start = parseTimeToMinutes(this.settings.startMonitorTime, 8 * 60 + 30);
    const end = parseTimeToMinutes(this.settings.endMonitorTime, 20 * 60);
    if (end <= start) return curMin >= end;
    return curMin < start || curMin >= end;
  }

  public async tick(
    elapsedSec: number,
    idleSec: number,
    now: Date,
    checkDnd: () => Promise<DndCheckResult>
  ): Promise<void> {
    const dt = Math.max(0, elapsedSec);

    // Calendar day rollover: reset daily cycles cleanly
    const todayKey = formatDateKey(now);
    if (todayKey !== this.lastDateKey) {
      this.lastDateKey = todayKey;
      this.snoozeStreak = 0;
      this.resetCycles();
    }

    if (this.inSession) {
      this.phase = 'in-session';
      this.emitSnapshot();
      return;
    }

    if (!this.settings.microEnabled && !this.settings.macroEnabled) {
      this.phase = 'all-disabled';
      this.pendingTier = null;
      this.postMeetingBufferSec = 0;
      this.emitSnapshot();
      return;
    }

    if (this.dndManual) {
      this.phase = 'dnd-manual';
      this.emitSnapshot();
      return;
    }

    if (this.manualPauseRemainingSec > 0) {
      this.manualPauseRemainingSec = Math.max(0, this.manualPauseRemainingSec - dt);
      this.phase = 'paused-manual';
      this.emitSnapshot();
      return;
    }

    if (this.isOutsideMonitoringHours(now)) {
      this.phase = 'after-hours';
      this.pendingTier = null;
      this.postMeetingBufferSec = 0;
      this.emitSnapshot();
      return;
    }

    if (this.isInLunchWindow(now)) {
      this.phase = 'lunch-dnd';
      this.emitSnapshot();
      return;
    }

    // Active-usage tracking & long-idle cycle reset
    const idleResetSec = this.settings.idleResetMin * 60;
    const isActivelyOperating = !this.isLocked && idleSec < 60;
    this.isUserActive = isActivelyOperating;

    if (this.isLocked || (this.settings.activeTrackingOnly && idleSec >= idleResetSec)) {
      if (!this.wasIdleResetTriggered) {
        this.wasIdleResetTriggered = true;
        this.resetCycles();
      }
      this.phase = 'idle-paused';
      this.emitSnapshot();
      return;
    }

    if (this.wasIdleResetTriggered && isActivelyOperating) {
      this.wasIdleResetTriggered = false;
    }

    if (this.settings.activeTrackingOnly && !isActivelyOperating) {
      this.phase = 'idle-paused';
      this.emitSnapshot();
      return;
    }

    // Startup delay before Cycle 1
    if (this.startupDelayRemainingSec > 0) {
      this.startupDelayRemainingSec = Math.max(0, this.startupDelayRemainingSec - dt);
      this.phase = this.startupDelayRemainingSec > 0 ? 'startup-delay' : 'active';
      this.emitSnapshot();
      return;
    }

    // Handle deferred break from meeting / fullscreen video
    if (this.pendingTier) {
      const dnd = this.settings.smartDndNativeToast ? await checkDnd() : { busy: false, reason: 'none' as const };
      if (dnd.busy) {
        this.phase = 'meeting-defer';
        this.postMeetingBufferSec = this.settings.postMeetingBufferMin * 60;
        this.emitSnapshot();
        return;
      }
      this.postMeetingBufferSec = Math.max(0, this.postMeetingBufferSec - dt);
      if (this.postMeetingBufferSec <= 0) {
        const tierToFire = this.pendingTier;
        this.pendingTier = null;
        this.lastDndNotifiedReason = 'none';
        this.inSession = true;
        this.phase = 'in-session';
        this.emitSnapshot();
        this.callbacks.onTriggerBreak(tierToFire, this.snoozeStreak);
        return;
      }
      this.phase = 'meeting-defer';
      this.emitSnapshot();
      return;
    }

    // Normal countdown advancement (independently respects microEnabled / macroEnabled)
    this.phase = 'active';
    if (this.settings.microEnabled) {
      this.microRemainingSec = Math.max(0, this.microRemainingSec - dt);
    }
    if (this.settings.macroEnabled) {
      this.macroRemainingSec = Math.max(0, this.macroRemainingSec - dt);
    }

    // Dual-tier conflict rule: macro takes priority if both enabled and coincide within 60s
    let dueTier: ExerciseTier | null = null;
    if (this.settings.macroEnabled && this.macroRemainingSec <= 0) {
      dueTier = 'macro';
      if (this.settings.microEnabled) {
        this.microRemainingSec = this.settings.microInterval * 60;
      }
    } else if (this.settings.microEnabled && this.microRemainingSec <= 0) {
      if (this.settings.macroEnabled && this.macroRemainingSec <= 60) {
        dueTier = 'macro';
        this.macroRemainingSec = 0;
        this.microRemainingSec = this.settings.microInterval * 60;
      } else {
        dueTier = 'micro';
      }
    }

    if (dueTier) {
      const dnd = this.settings.smartDndNativeToast ? await checkDnd() : { busy: false, reason: 'none' as const };
      if (dnd.busy && dnd.reason !== 'none') {
        this.pendingTier = dueTier;
        this.postMeetingBufferSec = this.settings.postMeetingBufferMin * 60;
        this.phase = 'meeting-defer';
        if (this.lastDndNotifiedReason !== dnd.reason) {
          this.lastDndNotifiedReason = dnd.reason;
          this.callbacks.onDndDefer(dueTier, dnd.reason);
        }
        this.emitSnapshot();
        return;
      }

      this.inSession = true;
      this.phase = 'in-session';
      this.emitSnapshot();
      this.callbacks.onTriggerBreak(dueTier, this.snoozeStreak);
      return;
    }

    this.emitSnapshot();
  }
}
