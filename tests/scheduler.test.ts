import { describe, expect, it, vi } from 'vitest';
import { BreakScheduler } from '../electron/scheduler';
import { DEFAULT_SETTINGS, type SettingsConfig } from '../electron/sharedTypes';

function makeSettings(patch: Partial<SettingsConfig> = {}): SettingsConfig {
  return {
    ...DEFAULT_SETTINGS,
    startupDelayMin: 0,
    microInterval: 20,
    macroInterval: 60,
    endMonitorTime: '20:00',
    lunchDndEnabled: true,
    lunchStart: '12:00',
    lunchEnd: '13:30',
    activeTrackingOnly: true,
    idleResetMin: 5,
    postMeetingBufferMin: 3,
    ...patch
  };
}

const freeDnd = async () => ({ busy: false, reason: 'none' as const });

describe('BreakScheduler', () => {
  it('waits startupDelayMin before advancing break timers', async () => {
    const onTrigger = vi.fn();
    const s = new BreakScheduler(makeSettings({ startupDelayMin: 30 }), {
      onTriggerBreak: onTrigger,
      onDndDefer: vi.fn()
    }, new Date(2026, 11, 19, 9, 0, 0));

    await s.tick(600, 0, new Date(2026, 11, 19, 9, 10, 0), freeDnd);
    expect(s.getSnapshot().phase).toBe('startup-delay');
    expect(s.getSnapshot().startupDelayRemainingSec).toBe(1200);
    expect(s.getSnapshot().microRemainingSec).toBe(1200); // untouched

    await s.tick(1200, 0, new Date(2026, 11, 19, 9, 30, 0), freeDnd);
    expect(s.getSnapshot().phase).toBe('active');
    expect(onTrigger).not.toHaveBeenCalled();
  });

  it('freezes when user stops operating and resets cycle after idleResetMin or lock-screen', async () => {
    const s = new BreakScheduler(makeSettings({ microInterval: 20, idleResetMin: 5 }), {
      onTriggerBreak: vi.fn(),
      onDndDefer: vi.fn()
    }, new Date(2026, 11, 19, 10, 0, 0));

    // Active for 10 min -> micro remaining = 600s
    await s.tick(600, 5, new Date(2026, 11, 19, 10, 10, 0), freeDnd);
    expect(s.getSnapshot().microRemainingSec).toBe(600);

    // Idle for 90s (< 5 min): timer freezes, does NOT advance
    await s.tick(60, 90, new Date(2026, 11, 19, 10, 11, 0), freeDnd);
    expect(s.getSnapshot().phase).toBe('idle-paused');
    expect(s.getSnapshot().microRemainingSec).toBe(600);

    // Idle >= 5 min: resets cycle back to 1200s
    await s.tick(60, 310, new Date(2026, 11, 19, 10, 16, 0), freeDnd);
    expect(s.getSnapshot().microRemainingSec).toBe(1200);
  });

  it('stops monitoring outside startMonitorTime..endMonitorTime and during lunch DND', async () => {
    const onTrigger = vi.fn();
    const s = new BreakScheduler(makeSettings({ microInterval: 10, startMonitorTime: '08:30', endMonitorTime: '20:00' }), {
      onTriggerBreak: onTrigger,
      onDndDefer: vi.fn()
    }, new Date(2026, 11, 19, 6, 30, 0));

    // Early morning before startMonitorTime -> paused outside monitoring window
    await s.tick(700, 0, new Date(2026, 11, 19, 6, 40, 0), freeDnd);
    expect(s.getSnapshot().phase).toBe('after-hours');
    expect(onTrigger).not.toHaveBeenCalled();

    await s.tick(700, 0, new Date(2026, 11, 19, 12, 15, 0), freeDnd);
    expect(s.getSnapshot().phase).toBe('lunch-dnd');
    expect(onTrigger).not.toHaveBeenCalled();

    await s.tick(700, 0, new Date(2026, 11, 19, 20, 5, 0), freeDnd);
    expect(s.getSnapshot().phase).toBe('after-hours');
    expect(onTrigger).not.toHaveBeenCalled();
  });

  it('upgrades to macro and resets micro when both timers coincide', async () => {
    const onTrigger = vi.fn();
    const s = new BreakScheduler(makeSettings({ microInterval: 20, macroInterval: 60 }), {
      onTriggerBreak: onTrigger,
      onDndDefer: vi.fn()
    }, new Date(2026, 11, 19, 14, 0, 0));

    // Tick 60 minutes straight
    await s.tick(3600, 0, new Date(2026, 11, 19, 15, 0, 0), freeDnd);
    expect(onTrigger).toHaveBeenCalledTimes(1);
    expect(onTrigger).toHaveBeenCalledWith('macro', 0);
    expect(s.getSnapshot().microRemainingSec).toBe(1200);
  });

  it('defers with native toast during camera meeting and triggers after postMeetingBufferMin', async () => {
    const onTrigger = vi.fn();
    const onDefer = vi.fn();
    const s = new BreakScheduler(makeSettings({ microInterval: 20, postMeetingBufferMin: 3 }), {
      onTriggerBreak: onTrigger,
      onDndDefer: onDefer
    }, new Date(2026, 11, 19, 14, 0, 0));

    // Camera occupied at trigger time
    await s.tick(1200, 0, new Date(2026, 11, 19, 14, 20, 0), async () => ({ busy: true, reason: 'camera' }));
    expect(onTrigger).not.toHaveBeenCalled();
    expect(onDefer).toHaveBeenCalledWith('micro', 'camera');
    expect(s.getSnapshot().phase).toBe('meeting-defer');

    // Meeting ends: 2 minutes active -> still buffering (3 min required)
    await s.tick(120, 0, new Date(2026, 11, 19, 14, 22, 0), freeDnd);
    expect(onTrigger).not.toHaveBeenCalled();

    // Another 60s -> buffer completes -> fires micro break
    await s.tick(60, 0, new Date(2026, 11, 19, 14, 23, 0), freeDnd);
    expect(onTrigger).toHaveBeenCalledWith('micro', 0);
  });

  it('tracks consecutive snoozes and resets streak on valid completion', async () => {
    const s = new BreakScheduler(makeSettings(), {
      onTriggerBreak: vi.fn(),
      onDndDefer: vi.fn()
    }, new Date(2026, 11, 19, 14, 0, 0));

    s.snooze('micro', 10);
    s.snooze('micro', 10);
    expect(s.getSnapshot().snoozeStreak).toBe(2);

    s.completeSession('micro', true);
    expect(s.getSnapshot().snoozeStreak).toBe(0);
  });

  it('supports micro-only, macro-only, and both-disabled independent reminder toggles', async () => {
    // 1. Micro-only: macro never fires even after 90 minutes
    const onMicroOnly = vi.fn();
    const sMicro = new BreakScheduler(
      makeSettings({ microEnabled: true, macroEnabled: false, microInterval: 20, macroInterval: 30 }),
      { onTriggerBreak: onMicroOnly, onDndDefer: vi.fn() },
      new Date(2026, 11, 19, 14, 0, 0)
    );
    await sMicro.tick(1800, 0, new Date(2026, 11, 19, 14, 30, 0), freeDnd);
    expect(onMicroOnly).toHaveBeenCalledTimes(1);
    expect(onMicroOnly).toHaveBeenCalledWith('micro', 0);

    // 2. Macro-only: micro never fires at 20 min, macro fires cleanly at 60 min
    const onMacroOnly = vi.fn();
    const sMacro = new BreakScheduler(
      makeSettings({ microEnabled: false, macroEnabled: true, microInterval: 20, macroInterval: 60 }),
      { onTriggerBreak: onMacroOnly, onDndDefer: vi.fn() },
      new Date(2026, 11, 19, 14, 0, 0)
    );
    await sMacro.tick(1800, 0, new Date(2026, 11, 19, 14, 30, 0), freeDnd);
    expect(onMacroOnly).not.toHaveBeenCalled();
    await sMacro.tick(1800, 0, new Date(2026, 11, 19, 15, 0, 0), freeDnd);
    expect(onMacroOnly).toHaveBeenCalledTimes(1);
    expect(onMacroOnly).toHaveBeenCalledWith('macro', 0);

    // 3. Both disabled -> all-disabled phase, zero triggers, recovers when re-enabled
    const onNone = vi.fn();
    const sNone = new BreakScheduler(
      makeSettings({ microEnabled: false, macroEnabled: false }),
      { onTriggerBreak: onNone, onDndDefer: vi.fn() },
      new Date(2026, 11, 19, 14, 0, 0)
    );
    await sNone.tick(3600, 0, new Date(2026, 11, 19, 15, 0, 0), freeDnd);
    expect(sNone.getSnapshot().phase).toBe('all-disabled');
    expect(onNone).not.toHaveBeenCalled();

    sNone.updateSettings(makeSettings({ microEnabled: true, macroEnabled: false, microInterval: 15 }));
    expect(sNone.getSnapshot().phase).toBe('active');
    expect(sNone.getSnapshot().microRemainingSec).toBe(900);
  });
});
