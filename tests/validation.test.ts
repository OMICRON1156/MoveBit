import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, sanitizeSettings } from '../electron/sharedTypes';
import { resolveExercises } from '../src/data/exerciseCatalog';
import { planSessionExercises } from '../src/engine/sessionPlanner';
import {
  makeLibraryDraft,
  makeRhythmDraft,
  makeScheduleDraft,
  parseIntField,
  parseTimeField,
  validateLibraryDraft,
  validateRhythmDraft,
  validateScheduleDraft
} from '../src/views/settings/SettingsControls';

describe('Settings Numeric (0-200) & Time Window Validation', () => {
  it('enforces integer bounds up to 200 and states positive rules on decimals, negatives, blanks, or overflow', () => {
    expect(parseIntField('0', 0, 200, '启动延迟')).toEqual({ ok: true, value: 0 });
    expect(parseIntField('200', 0, 200, '启动延迟')).toEqual({ ok: true, value: 200 });

    const over = parseIntField('201', 0, 200, '启动延迟');
    expect(over.ok).toBe(false);
    if (!over.ok) {
      expect(over.error).toBe('启动延迟请填写 0 至 200 的整数');
      expect(over.error).not.toMatch(/非法|不合法/);
    }

    const decimal = parseIntField('12.5', 1, 200, '轻放松间隔');
    expect(decimal.ok).toBe(false);
    if (!decimal.ok) {
      expect(decimal.error).toBe('轻放松间隔请填写 1 至 200 的整数');
    }

    const negative = parseIntField('-5', 0, 200, '动作间休息时长');
    expect(negative.ok).toBe(false);
    if (!negative.ok) {
      expect(negative.error).toBe('动作间休息时长请填写 0 至 200 的整数');
    }

    expect(parseIntField('0', 1, 200, '轻放松间隔').ok).toBe(false);
    expect(parseIntField('', 0, 200, '启动延迟').ok).toBe(false);
    expect(parseIntField('abc', 1, 200, '每日目标时长').ok).toBe(false);
  });

  it('normalizes valid 24h HH:mm times and rejects invalid hours, minutes, or formats', () => {
    expect(parseTimeField('8:30', '开始提醒时间')).toEqual({ ok: true, value: '08:30', minutes: 510 });
    expect(parseTimeField('12：05', '午休开始时间')).toEqual({ ok: true, value: '12:05', minutes: 725 });
    expect(parseTimeField('24:00', '结束提醒时间').ok).toBe(false);
    expect(parseTimeField('12:60', '午休结束时间').ok).toBe(false);
    expect(parseTimeField('08:5', '开始提醒时间').ok).toBe(false);
    expect(parseTimeField('', '开始提醒时间').ok).toBe(false);
  });

  it('validates rhythm drafts within 0-200 and skips disabled tier fields cleanly', () => {
    const base = makeRhythmDraft(DEFAULT_SETTINGS);
    const overMax = validateRhythmDraft({ ...base, macroInterval: '240', restBetweenSec: '0' }, DEFAULT_SETTINGS);
    expect(overMax.ok).toBe(false);
    if (!overMax.ok) {
      expect(overMax.errors.macroInterval).toContain('200');
      expect(overMax.errors.restBetweenSec).toBeUndefined();
    }

    // Disabling macro bypasses macroInterval/macroDuration and cross-interval check
    const microOnly = validateRhythmDraft(
      { ...base, microEnabled: true, microInterval: '90', macroEnabled: false, macroInterval: '0', macroDuration: '999' },
      DEFAULT_SETTINGS
    );
    expect(microOnly.ok).toBe(true);
    if (microOnly.ok) {
      expect(microOnly.patch.microEnabled).toBe(true);
      expect(microOnly.patch.macroEnabled).toBe(false);
      expect(microOnly.patch.microInterval).toBe(90);
    }

    // Allowing 0 for restBetweenSec and nudgeAfterSnoozes
    const zeroAllowed = validateRhythmDraft(
      { ...base, restBetweenSec: '0', nudgeAfterSnoozes: '0', dailyGoalMin: '200' },
      DEFAULT_SETTINGS
    );
    expect(zeroAllowed.ok).toBe(true);
  });

  it('validates monitor window and requires lunch DND to fall strictly inside monitor hours', () => {
    const base = makeScheduleDraft(DEFAULT_SETTINGS);

    // End before start -> rejected
    const inverted = validateScheduleDraft({ ...base, startMonitorTime: '18:00', endMonitorTime: '09:00' }, DEFAULT_SETTINGS);
    expect(inverted.ok).toBe(false);
    if (!inverted.ok) expect(inverted.errors.endMonitorTime).toBeTruthy();

    // Lunch outside monitor window -> rejected
    const badLunch = validateScheduleDraft(
      { ...base, startMonitorTime: '09:00', endMonitorTime: '18:00', lunchDndEnabled: true, lunchStart: '08:30', lunchEnd: '19:00' },
      DEFAULT_SETTINGS
    );
    expect(badLunch.ok).toBe(false);
    if (!badLunch.ok) {
      expect(badLunch.errors.lunchStart).toBeTruthy();
      expect(badLunch.errors.lunchEnd).toBeTruthy();
    }

    // Valid normalized window + 0 startup delay & 0 post-meeting buffer
    const valid = validateScheduleDraft(
      {
        ...base,
        startMonitorTime: '9:00',
        endMonitorTime: '18:30',
        lunchStart: '12:00',
        lunchEnd: '13:30',
        startupDelayMin: '0',
        postMeetingBufferMin: '0',
        idleResetMin: '200'
      },
      DEFAULT_SETTINGS
    );
    expect(valid.ok).toBe(true);
    if (valid.ok) {
      expect(valid.patch.startMonitorTime).toBe('09:00');
      expect(valid.patch.postMeetingBufferMin).toBe(0);
      expect(valid.patch.idleResetMin).toBe(200);
    }
  });

  it('caps library exercise targets to 1-200 and clamps persisted settings in sanitizeSettings', () => {
    const resolved = resolveExercises(DEFAULT_SETTINGS);
    const draft = makeLibraryDraft(DEFAULT_SETTINGS);
    const firstId = resolved[0].id;
    draft.items[firstId] = { enabled: true, target: '250' };

    const invalidLib = validateLibraryDraft(draft, resolved);
    expect(invalidLib.ok).toBe(false);
    if (!invalidLib.ok) expect(invalidLib.errors[firstId]).toContain('1 至 200 的整数');

    // Exercise target of 0 must be rejected (conflicts with toggle switch)
    draft.items[firstId] = { enabled: true, target: '0' };
    const zeroLib = validateLibraryDraft(draft, resolved);
    expect(zeroLib.ok).toBe(false);
    if (!zeroLib.ok) expect(zeroLib.errors[firstId]).toContain('1 至 200 的整数');

    const sanitized = sanitizeSettings({
      microEnabled: false,
      macroEnabled: true,
      microInterval: 999,
      restBetweenSec: 0,
      postMeetingBufferMin: 0,
      exerciseOverrides: { [firstId]: { enabled: true, target: 350 } }
    });
    expect(sanitized.microEnabled).toBe(false);
    expect(sanitized.macroEnabled).toBe(true);
    expect(sanitized.microInterval).toBe(200);
    expect(sanitized.restBetweenSec).toBe(0);
    expect(sanitized.postMeetingBufferMin).toBe(0);
    expect(sanitized.exerciseOverrides[firstId]?.target).toBe(200);

    // Null, blank string, or NaN persisted fields must safely fall back to defaults rather than coercing to 0
    const corrupted = sanitizeSettings({
      microInterval: null as unknown as number,
      dailyGoalMin: '' as unknown as number,
      restBetweenSec: Number.NaN,
      startupDelayMin: undefined
    });
    expect(corrupted.microInterval).toBe(DEFAULT_SETTINGS.microInterval);
    expect(corrupted.dailyGoalMin).toBe(DEFAULT_SETTINGS.dailyGoalMin);
    expect(corrupted.restBetweenSec).toBe(DEFAULT_SETTINGS.restBetweenSec);
    expect(corrupted.startupDelayMin).toBe(DEFAULT_SETTINGS.startupDelayMin);
  });

  it('edits countdown seconds independently in pure-countdown mode without overwriting camera rep targets', () => {
    const countdownSettings = sanitizeSettings({ cameraEnabled: false });
    expect(countdownSettings.cameraEnabled).toBe(false);

    const resolved = resolveExercises(countdownSettings);
    const squat = resolved.find((e) => e.id === 'squat')!;
    expect(squat.target).toBe(36);
    expect(squat.countdownSec).toBe(60);

    const draft = makeLibraryDraft(countdownSettings);
    expect(draft.mode).toBe('countdown');
    expect(draft.items.squat.target).toBe('60');

    // Update squat countdown to 45s and verify camera rep target stays 36
    draft.items.squat = { enabled: true, target: '45' };
    const valid = validateLibraryDraft(draft, resolved);
    expect(valid.ok).toBe(true);
    if (valid.ok) {
      expect(valid.patch.exerciseOverrides?.squat).toEqual({
        enabled: true,
        target: 36,
        countdownSec: 45
      });
    }

    // Reject out-of-range countdown values with positive wording
    draft.items.squat = { enabled: true, target: '0' };
    const invalid = validateLibraryDraft(draft, resolved);
    expect(invalid.ok).toBe(false);
    if (!invalid.ok) {
      expect(invalid.errors.squat).toContain('1 至 200 的整数');
      expect(invalid.errors.squat).not.toMatch(/非法|不合法/);
    }

    // Verify pure-countdown session planner schedules ~8 standing exercises for a 10-min macro break
    const macroPlan = planSessionExercises('macro', { ...countdownSettings, macroDuration: 10, restBetweenSec: 10 }, []);
    expect(macroPlan.length).toBeGreaterThanOrEqual(7);
    expect(macroPlan.length).toBeLessThanOrEqual(9);
  });
});
