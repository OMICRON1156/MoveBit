import { describe, expect, it } from 'vitest';
import {
  createExerciseEvaluator,
  createHandExerciseEvaluator,
  StandingCalibrator
} from '../src/engine/exerciseEvaluators';
import type { NormalizedLandmark } from '../src/types/models';

function makePose(overrides: Partial<Record<number, Partial<NormalizedLandmark>>> = {}): NormalizedLandmark[] {
  const pts: NormalizedLandmark[] = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, visibility: 0.9 }));
  // Neutral upright front-camera pose (knees/ankles intentionally invisible to simulate laptop desk angle!)
  pts[0] = { x: 0.5, y: 0.28, visibility: 0.98 }; // nose
  pts[2] = { x: 0.47, y: 0.25, visibility: 0.95 }; // left eye
  pts[5] = { x: 0.53, y: 0.25, visibility: 0.95 }; // right eye
  pts[7] = { x: 0.43, y: 0.27, visibility: 0.90 }; // left ear
  pts[8] = { x: 0.57, y: 0.27, visibility: 0.90 }; // right ear
  pts[11] = { x: 0.38, y: 0.44, visibility: 0.98 }; // left shoulder (width = 0.24)
  pts[12] = { x: 0.62, y: 0.44, visibility: 0.98 }; // right shoulder
  pts[13] = { x: 0.34, y: 0.58, visibility: 0.90 }; // left elbow
  pts[14] = { x: 0.66, y: 0.58, visibility: 0.90 }; // right elbow
  pts[15] = { x: 0.34, y: 0.72, visibility: 0.90 }; // left wrist
  pts[16] = { x: 0.66, y: 0.72, visibility: 0.90 }; // right wrist
  pts[25] = { x: 0.42, y: 0.99, visibility: 0.05 }; // knees cropped out
  pts[26] = { x: 0.58, y: 0.99, visibility: 0.05 };

  for (const [idxStr, patch] of Object.entries(overrides)) {
    const idx = Number(idxStr);
    pts[idx] = { ...pts[idx], ...patch };
  }
  return pts;
}

describe('Exercise Evaluators (Laptop-Angle Resilient)', () => {
  it('calibrates standing posture when head & shoulders are centered and stable', () => {
    const calib = new StandingCalibrator();
    let snap = calib.update(makePose(), 0.5);
    expect(snap.ready).toBe(false);
    snap = calib.update(makePose(), 0.8);
    expect(snap.ready).toBe(true);
    expect(snap.baselineShoulderY).toBeCloseTo(0.44, 2);
  });

  it('detects person leaving camera view cleanly', () => {
    const ev = createExerciseEvaluator('squat', 'gentle');
    const tick = ev.update(null, 0.1);
    expect(tick.personPresent).toBe(false);
    expect(tick.repDelta).toBe(0);
  });

  it('counts squats reliably even when knees and ankles are cropped out by laptop webcam', () => {
    const ev = createExerciseEvaluator('squat', 'gentle', true, { shoulderY: 0.44, shoulderWidth: 0.24 });
    let reps = 0;
    // Neutral frames
    for (let i = 0; i < 4; i++) reps += ev.update(makePose(), 0.1).repDelta;
    // Squat down (shoulders dip by 0.10 -> 0.10 / 0.24 = 0.41 > threshold)
    for (let i = 0; i < 6; i++) {
      reps += ev.update(makePose({ 0: { y: 0.38 }, 11: { y: 0.54 }, 12: { y: 0.54 } }), 0.1).repDelta;
    }
    // Stand back up
    for (let i = 0; i < 6; i++) {
      reps += ev.update(makePose(), 0.1).repDelta;
    }
    expect(reps).toBe(1);
  });

  it('counts neck turns smoothly left and right', () => {
    const ev = createExerciseEvaluator('neck_turn', 'gentle');
    let reps = 0;
    for (let i = 0; i < 4; i++) reps += ev.update(makePose(), 0.1).repDelta;
    // Turn right (nose shifts right)
    for (let i = 0; i < 5; i++) reps += ev.update(makePose({ 0: { x: 0.55 } }), 0.1).repDelta;
    // Return center
    for (let i = 0; i < 6; i++) reps += ev.update(makePose({ 0: { x: 0.50 } }), 0.1).repDelta;
    // Turn left
    for (let i = 0; i < 5; i++) reps += ev.update(makePose({ 0: { x: 0.45 } }), 0.1).repDelta;
    expect(reps).toBe(2);
  });

  it('accumulates hold seconds for neck tilt and pauses when upright', () => {
    const ev = createExerciseEvaluator('neck_tilt', 'gentle');
    let hold = 0;
    // Upright -> 0 hold
    for (let i = 0; i < 4; i++) hold += ev.update(makePose(), 0.5).holdDeltaSec;
    expect(hold).toBe(0);
    // Tilted head (~22 deg) -> accumulates hold seconds
    for (let i = 0; i < 6; i++) {
      hold += ev.update(makePose({ 2: { x: 0.47, y: 0.23 }, 5: { x: 0.53, y: 0.27 } }), 0.5).holdDeltaSec;
    }
    expect(hold).toBeGreaterThan(1.5);
  });

  it('counts silent jumping jacks via overhead wrist sweep without requiring floor jump', () => {
    const ev = createExerciseEvaluator('jumping_jack', 'gentle', true);
    let reps = 0;
    for (let i = 0; i < 4; i++) reps += ev.update(makePose(), 0.1).repDelta;
    // Arms overhead
    for (let i = 0; i < 6; i++) {
      reps += ev.update(makePose({ 15: { y: 0.14 }, 16: { y: 0.14 } }), 0.1).repDelta;
    }
    // Arms down
    for (let i = 0; i < 6; i++) {
      reps += ev.update(makePose({ 15: { y: 0.72 }, 16: { y: 0.72 } }), 0.1).repDelta;
    }
    expect(reps).toBe(1);
  });

  it('counts W-back-pull from high raise to pulled-down elbows', () => {
    const ev = createExerciseEvaluator('w_back_pull', 'gentle');
    let reps = 0;
    for (let i = 0; i < 4; i++) {
      reps += ev.update(makePose({ 15: { y: 0.15 }, 16: { y: 0.15 }, 13: { y: 0.30 }, 14: { y: 0.30 } }), 0.1).repDelta;
    }
    // W-back-pull
    for (let i = 0; i < 4; i++) {
      reps += ev.update(makePose({ 15: { y: 0.42 }, 16: { y: 0.42 }, 13: { y: 0.56 }, 14: { y: 0.56 } }), 0.1).repDelta;
    }
    expect(reps).toBe(1);
  });

  it('counts continuous left-right-left torso twists smoothly without pausing dead-center', () => {
    const ev = createExerciseEvaluator('torso_twist', 'gentle', true, { shoulderY: 0.44, shoulderWidth: 0.24 });
    let reps = 0;
    // Establish baseline
    for (let i = 0; i < 3; i++) reps += ev.update(makePose(), 0.1).repDelta;
    // Twist right continuously (arms sweep right + 3D shoulder depth yaw)
    for (let i = 0; i < 4; i++) {
      reps += ev.update(
        makePose({
          11: { x: 0.40, z: 0.14 },
          12: { x: 0.60, z: -0.14 },
          13: { x: 0.50 },
          14: { x: 0.66 },
          15: { x: 0.58 },
          16: { x: 0.64 }
        }),
        0.1
      ).repDelta;
    }
    // Swing straight to left WITHOUT stopping dead-center!
    for (let i = 0; i < 4; i++) {
      reps += ev.update(
        makePose({
          11: { x: 0.40, z: -0.14 },
          12: { x: 0.60, z: 0.14 },
          13: { x: 0.34 },
          14: { x: 0.50 },
          15: { x: 0.36 },
          16: { x: 0.42 }
        }),
        0.1
      ).repDelta;
    }
    // Swing straight back right again
    for (let i = 0; i < 4; i++) {
      reps += ev.update(
        makePose({
          11: { x: 0.40, z: 0.14 },
          12: { x: 0.60, z: -0.14 },
          13: { x: 0.50 },
          14: { x: 0.66 },
          15: { x: 0.58 },
          16: { x: 0.64 }
        }),
        0.1
      ).repDelta;
    }
    expect(reps).toBe(3);
  });

  it('counts alternating 180-degree arm windmills without deadlocking', () => {
    const ev = createExerciseEvaluator('arm_windmill', 'gentle');
    let reps = 0;
    // Left arm up while right arm is down
    for (let i = 0; i < 4; i++) reps += ev.update(makePose({ 15: { y: 0.20 }, 16: { y: 0.66 } }), 0.15).repDelta;
    // Half turn: left arm down while right arm is up
    for (let i = 0; i < 4; i++) reps += ev.update(makePose({ 15: { y: 0.66 }, 16: { y: 0.20 } }), 0.15).repDelta;
    // Another half turn: left up, right down
    for (let i = 0; i < 4; i++) reps += ev.update(makePose({ 15: { y: 0.20 }, 16: { y: 0.66 } }), 0.15).repDelta;
    expect(reps).toBeGreaterThanOrEqual(2);
  });

  it('counts alternating cross-knee crunches via vertical elbow & knee asymmetry', () => {
    const ev = createExerciseEvaluator('cross_knee', 'gentle');
    let reps = 0;
    for (let i = 0; i < 3; i++) reps += ev.update(makePose(), 0.1).repDelta;
    // Left elbow crunches down while right elbow stays high
    for (let i = 0; i < 4; i++) reps += ev.update(makePose({ 13: { y: 0.62 }, 14: { y: 0.42 } }), 0.1).repDelta;
    // Right elbow crunches down while left elbow stays high
    for (let i = 0; i < 4; i++) reps += ev.update(makePose({ 13: { y: 0.42 }, 14: { y: 0.62 } }), 0.1).repDelta;
    expect(reps).toBe(2);
  });

  it('counts continuous left-right-left neck turns without requiring center pause', () => {
    const ev = createExerciseEvaluator('neck_turn', 'gentle');
    let reps = 0;
    for (let i = 0; i < 3; i++) reps += ev.update(makePose(), 0.1).repDelta;
    for (let i = 0; i < 4; i++) reps += ev.update(makePose({ 0: { x: 0.55 } }), 0.1).repDelta;
    for (let i = 0; i < 4; i++) reps += ev.update(makePose({ 0: { x: 0.45 } }), 0.1).repDelta;
    for (let i = 0; i < 4; i++) reps += ev.update(makePose({ 0: { x: 0.55 } }), 0.1).repDelta;
    expect(reps).toBe(3);
  });

  it('accumulates hold time for new seated arm_cross_stretch and triceps_stretch poses', () => {
    const crossEv = createExerciseEvaluator('arm_cross_stretch', 'gentle');
    expect(crossEv.update(makePose(), 0.5).holdDeltaSec).toBe(0);
    // Left wrist crosses cleanly past midline (x=0.50 -> 0.58) at chest height
    expect(crossEv.update(makePose({ 15: { x: 0.58, y: 0.46 } }), 0.5).holdDeltaSec).toBeGreaterThan(0);

    const triEv = createExerciseEvaluator('triceps_stretch', 'gentle');
    expect(triEv.update(makePose(), 0.5).holdDeltaSec).toBe(0);
    expect(triEv.update(makePose({ 13: { x: 0.46, y: 0.24 }, 15: { x: 0.50, y: 0.34 } }), 0.5).holdDeltaSec).toBeGreaterThan(0);
  });
});

function makeOpenHand(flipBack = false): NormalizedLandmark[] {
  const s = flipBack ? -1 : 1;
  const h: NormalizedLandmark[] = Array.from({ length: 21 }, () => ({ x: 0.5, y: 0.5 }));
  h[0] = { x: 0.5, y: 0.72 }; // wrist
  // Thumb
  h[1] = { x: 0.5 - 0.05 * s, y: 0.66 };
  h[2] = { x: 0.5 - 0.09 * s, y: 0.60 };
  h[3] = { x: 0.5 - 0.14 * s, y: 0.53 };
  h[4] = { x: 0.5 - 0.19 * s, y: 0.46 };
  // Index
  h[5] = { x: 0.5 - 0.06 * s, y: 0.52 };
  h[6] = { x: 0.5 - 0.08 * s, y: 0.41 };
  h[7] = { x: 0.5 - 0.09 * s, y: 0.34 };
  h[8] = { x: 0.5 - 0.10 * s, y: 0.27 };
  // Middle
  h[9] = { x: 0.5, y: 0.50 };
  h[10] = { x: 0.5, y: 0.38 };
  h[11] = { x: 0.5, y: 0.31 };
  h[12] = { x: 0.5, y: 0.24 };
  // Ring
  h[13] = { x: 0.5 + 0.05 * s, y: 0.52 };
  h[14] = { x: 0.5 + 0.07 * s, y: 0.41 };
  h[15] = { x: 0.5 + 0.08 * s, y: 0.34 };
  h[16] = { x: 0.5 + 0.09 * s, y: 0.28 };
  // Pinky
  h[17] = { x: 0.5 + 0.10 * s, y: 0.56 };
  h[18] = { x: 0.5 + 0.14 * s, y: 0.47 };
  h[19] = { x: 0.5 + 0.17 * s, y: 0.41 };
  h[20] = { x: 0.5 + 0.20 * s, y: 0.35 };
  return h;
}

function makeSixHand(flipBack = false): NormalizedLandmark[] {
  const h = makeOpenHand(flipBack);
  // Curl index, middle, ring close into palm while keeping thumb & pinky extended wide!
  h[8] = { x: h[5].x, y: 0.57 };
  h[12] = { x: h[9].x, y: 0.57 };
  h[16] = { x: h[13].x, y: 0.58 };
  return h;
}

function makeEightHand(thumbAngleRad = -Math.PI * 0.75): NormalizedLandmark[] {
  const h = makeOpenHand(false);
  // Curl middle, ring, pinky while index stays straight up & thumb orbits around base h[2]
  h[12] = { x: h[9].x, y: 0.58 };
  h[16] = { x: h[13].x, y: 0.58 };
  h[20] = { x: h[17].x, y: 0.60 };
  const bx = (h[1].x + h[2].x) * 0.5;
  const by = (h[1].y + h[2].y) * 0.5;
  h[4] = { x: bx + Math.cos(thumbAngleRad) * 0.16, y: by + Math.sin(thumbAngleRad) * 0.16 };
  return h;
}

describe('Offline Hand & Gesture Evaluators (7 手部 Exercises)', () => {
  it('detects full palm-out -> palm-in -> palm-out round-trip cycles in gesture_six_spiral', () => {
    const ev = createHandExerciseEvaluator('gesture_six_spiral', 'gentle');
    let reps = 0;
    for (let i = 0; i < 4; i++) reps += ev.update([makeSixHand(false)], 0.1).repDelta;
    for (let i = 0; i < 5; i++) reps += ev.update([makeSixHand(true)], 0.1).repDelta;
    for (let i = 0; i < 5; i++) reps += ev.update([makeSixHand(false)], 0.1).repDelta;
    expect(reps).toBe(1);
    for (let i = 0; i < 5; i++) reps += ev.update([makeSixHand(true)], 0.1).repDelta;
    for (let i = 0; i < 5; i++) reps += ev.update([makeSixHand(false)], 0.1).repDelta;
    expect(reps).toBe(2);
  });

  it('counts full left-to-right round-trip cycles in wrist_side_bend', () => {
    const ev = createHandExerciseEvaluator('wrist_side_bend', 'gentle');
    const makeDeviated = (dx: number) => {
      const h = makeOpenHand(false);
      h[9] = { x: 0.5 + dx, y: 0.50 };
      return h;
    };
    let reps = 0;
    for (let i = 0; i < 3; i++) reps += ev.update([makeDeviated(0)], 0.1).repDelta;
    for (let i = 0; i < 5; i++) reps += ev.update([makeDeviated(0.11)], 0.1).repDelta;
    expect(reps).toBe(0); // Half-cycle waits for opposite bend
    for (let i = 0; i < 5; i++) reps += ev.update([makeDeviated(-0.11)], 0.1).repDelta;
    expect(reps).toBe(1); // Complete round-trip counts 1 rep
  });

  it('tracks open -> cup -> open umbrella cycles in palm_arch_cup', () => {
    const ev = createHandExerciseEvaluator('palm_arch_cup', 'gentle');
    const open = makeOpenHand(false);
    const cupped = makeOpenHand(false);
    // Pull all 5 tips tightly toward palm center
    for (const idx of [4, 8, 12, 16, 20]) {
      cupped[idx] = { x: 0.5, y: 0.54 };
    }
    let reps = 0;
    for (let i = 0; i < 4; i++) reps += ev.update([open], 0.1).repDelta;
    for (let i = 0; i < 5; i++) reps += ev.update([cupped], 0.1).repDelta;
    for (let i = 0; i < 5; i++) reps += ev.update([open], 0.1).repDelta;
    expect(reps).toBe(1);
  });

  it('accumulates hold time for gesture_eight_resist and counts 360-deg circles for gesture_eight_circle', () => {
    const resistEv = createHandExerciseEvaluator('gesture_eight_resist', 'gentle');
    expect(resistEv.update([makeEightHand(-Math.PI * 0.85)], 0.5).holdDeltaSec).toBeGreaterThan(0);

    const circleEv = createHandExerciseEvaluator('gesture_eight_circle', 'gentle');
    let reps = 0;
    for (let step = 0; step <= 24; step++) {
      const ang = (step / 24) * Math.PI * 2;
      reps += circleEv.update([makeEightHand(ang)], 0.08).repDelta;
    }
    expect(reps).toBeGreaterThanOrEqual(1);
  });
});
