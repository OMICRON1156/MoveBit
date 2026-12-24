import { describe, expect, it } from 'vitest';
import { EXERCISE_CATALOG } from '../src/data/exerciseCatalog';
import { MASCOT_BODY_CHOREOGRAPHIES } from '../src/components/three3d/mascotStudio/mascotBodyChoreography';
import { WEBXR_HAND_CHOREOGRAPHIES } from '../src/components/three3d/mascotStudio/webxrHandChoreography';

describe('Exercise Catalog (31 Exercises, 6 Body Parts & 100% Quaternius Mascot + WebXR Hand 3D Coverage)', () => {
  it('contains 21 micro exercises (14 seated upper-body + 7 hand-care) with tuned stretch durations and split-stage cues', () => {
    const micros = EXERCISE_CATALOG.filter((e) => e.tier === 'micro');
    const handExs = micros.filter((e) => e.part === '手部');
    expect(micros).toHaveLength(21);
    expect(handExs).toHaveLength(7);
    for (const ex of micros) {
      expect(ex.defaultTarget).toBeGreaterThanOrEqual(ex.mode === 'hold' ? 20 : 9);
      expect(ex.estimatedSecPerSet).toBeGreaterThanOrEqual(26);
      expect(ex.requiresStanding).toBe(false);
    }
    for (const hex of handExs) {
      expect(hex.trackingMode).toBe('hand');
    }
    // Verify bilateral stretches and directional exercises carry split-stage side-switch metadata
    const splitIds = EXERCISE_CATALOG.filter((e) => Boolean(e.splitStages)).map((e) => e.id).sort();
    expect(splitIds).toEqual([
      'arm_cross_stretch',
      'forearm_stretch',
      'gesture_eight_circle',
      'gesture_eight_resist',
      'neck_tilt',
      'seated_side',
      'shoulder_roll',
      'shoulder_touch_twist',
      'standing_side',
      'triceps_stretch'
    ]);
    // Verify occluded-friendly desk/behind-back stretches are marked
    expect(EXERCISE_CATALOG.find((e) => e.id === 'palm_arch_find')?.occludedFriendly).toBe(true);
    expect(EXERCISE_CATALOG.find((e) => e.id === 'anterior_shoulder_stretch')?.occludedFriendly).toBe(true);
  });

  it('scales macro standing workout targets to substantial 3x-4x sets and defines 60s pure countdowns', () => {
    const macros = EXERCISE_CATALOG.filter((e) => e.tier === 'macro');
    expect(macros).toHaveLength(10);
    for (const ex of macros) {
      expect(ex.defaultTarget).toBeGreaterThanOrEqual(32);
      expect(ex.defaultCountdownSec).toBe(60);
      expect(ex.estimatedSecPerSet).toBeGreaterThanOrEqual(74);
      expect(ex.requiresStanding).toBe(true);
    }
    const micros = EXERCISE_CATALOG.filter((e) => e.tier === 'micro');
    for (const ex of micros) {
      expect(ex.defaultCountdownSec).toBeGreaterThanOrEqual(20);
      expect(ex.defaultCountdownSec).toBeLessThanOrEqual(40);
    }
  });

  it('cleanly separates 下肢, 有氧, and 手部 across all exercises', () => {
    const lowerIds = EXERCISE_CATALOG.filter((e) => e.part === '下肢').map((e) => e.id).sort();
    const cardioIds = EXERCISE_CATALOG.filter((e) => e.part === '有氧').map((e) => e.id).sort();
    const handIds = EXERCISE_CATALOG.filter((e) => e.part === '手部').map((e) => e.id).sort();
    expect(lowerIds).toEqual(['calf_raise', 'squat', 'standing_lunge']);
    expect(cardioIds).toEqual(['cross_knee', 'high_knees', 'jumping_jack']);
    expect(handIds).toEqual([
      'gesture_eight_circle',
      'gesture_eight_resist',
      'gesture_six_spiral',
      'palm_arch_cup',
      'palm_arch_find',
      'wrist_side_bend',
      'wrist_up_down'
    ]);
  });

  it('has a dedicated 3D choreography (24 Quaternius mascot body + 7 W3C WebXR hand) for every single one of the 31 exercises', () => {
    expect(EXERCISE_CATALOG).toHaveLength(31);
    expect(Object.keys(MASCOT_BODY_CHOREOGRAPHIES)).toHaveLength(24);
    expect(Object.keys(WEBXR_HAND_CHOREOGRAPHIES)).toHaveLength(7);
    for (const ex of EXERCISE_CATALOG) {
      const has3D =
        ex.trackingMode === 'hand'
          ? ex.id in WEBXR_HAND_CHOREOGRAPHIES
          : ex.id in MASCOT_BODY_CHOREOGRAPHIES;
      expect(has3D, `Missing 3D choreography for ${ex.id}`).toBe(true);
    }
  });
});
