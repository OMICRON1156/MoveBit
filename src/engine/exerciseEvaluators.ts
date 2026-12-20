import type { NormalizedLandmark, StrictnessLevel } from '../types/models';

export interface EvaluationTick {
  personPresent: boolean;
  repDelta: number;
  holdDeltaSec: number;
  inTargetPose: boolean;
  hint: string;
}

export interface ExerciseEvaluator {
  update(landmarks: NormalizedLandmark[] | null, dtSec: number): EvaluationTick;
  reset(): void;
}

export interface HandExerciseEvaluator {
  update(hands: NormalizedLandmark[][], dtSec: number): EvaluationTick;
  reset(): void;
}

export interface CalibrationSnapshot {
  ready: boolean;
  progress: number; // 0..1
  message: string;
  baselineShoulderY: number;
  baselineShoulderWidth: number;
}

// MediaPipe Pose Landmark indices
const LM = {
  NOSE: 0,
  LEFT_EYE: 2,
  RIGHT_EYE: 5,
  LEFT_EAR: 7,
  RIGHT_EAR: 8,
  LEFT_SHOULDER: 11,
  RIGHT_SHOULDER: 12,
  LEFT_ELBOW: 13,
  RIGHT_ELBOW: 14,
  LEFT_WRIST: 15,
  RIGHT_WRIST: 16,
  LEFT_HIP: 23,
  RIGHT_HIP: 24,
  LEFT_KNEE: 25,
  RIGHT_KNEE: 26
} as const;

function strictFactor(strictness: StrictnessLevel): number {
  if (strictness === 'gentle') return 0.80;
  if (strictness === 'strict') return 1.18;
  return 1.0;
}

function isVis(lm: NormalizedLandmark | undefined, minVis = 0.35): lm is NormalizedLandmark {
  if (!lm) return false;
  return lm.visibility === undefined || lm.visibility >= minVis;
}

function dist2d(a: NormalizedLandmark, b: NormalizedLandmark): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function clampVal(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function coreMetrics(landmarks: NormalizedLandmark[] | null) {
  if (!landmarks || landmarks.length < 17) return null;
  const nose = landmarks[LM.NOSE];
  const ls = landmarks[LM.LEFT_SHOULDER];
  const rs = landmarks[LM.RIGHT_SHOULDER];
  if (!isVis(nose, 0.3) || !isVis(ls, 0.3) || !isVis(rs, 0.3)) return null;

  const shoulderMidX = (ls.x + rs.x) * 0.5;
  const shoulderMidY = (ls.y + rs.y) * 0.5;
  const shoulderWidth = Math.max(0.08, dist2d(ls, rs));

  const le = landmarks[LM.LEFT_EYE];
  const re = landmarks[LM.RIGHT_EYE];
  const lear = landmarks[LM.LEFT_EAR];
  const rear = landmarks[LM.RIGHT_EAR];
  const lelbow = landmarks[LM.LEFT_ELBOW];
  const relbow = landmarks[LM.RIGHT_ELBOW];
  const lw = landmarks[LM.LEFT_WRIST];
  const rw = landmarks[LM.RIGHT_WRIST];
  const lhip = landmarks[LM.LEFT_HIP];
  const rhip = landmarks[LM.RIGHT_HIP];
  const lknee = landmarks[LM.LEFT_KNEE];
  const rknee = landmarks[LM.RIGHT_KNEE];

  return {
    nose, ls, rs, le, re, lear, rear, lelbow, relbow, lw, rw, lhip, rhip, lknee, rknee,
    shoulderMidX, shoulderMidY, shoulderWidth
  };
}

export class StandingCalibrator {
  private stableSec = 0;
  private sumY = 0;
  private sumW = 0;
  private samples = 0;
  private readonly requiredSec = 1.2;

  public reset(): void {
    this.stableSec = 0;
    this.sumY = 0;
    this.sumW = 0;
    this.samples = 0;
  }

  public update(landmarks: NormalizedLandmark[] | null, dtSec: number): CalibrationSnapshot {
    const m = coreMetrics(landmarks);
    if (!m) {
      this.stableSec = Math.max(0, this.stableSec - dtSec * 0.8);
      return {
        ready: false,
        progress: this.stableSec / this.requiredSec,
        message: '请站入摄像头画面中',
        baselineShoulderY: 0.45,
        baselineShoulderWidth: 0.24
      };
    }

    const centeredX = m.shoulderMidX >= 0.22 && m.shoulderMidX <= 0.78;
    const headOk = m.nose.y >= 0.08 && m.nose.y <= 0.55;
    const widthOk = m.shoulderWidth >= 0.11 && m.shoulderWidth <= 0.56;

    if (!centeredX) {
      this.stableSec = Math.max(0, this.stableSec - dtSec * 0.5);
      return {
        ready: false,
        progress: this.stableSec / this.requiredSec,
        message: '请稍微向画面中央移动',
        baselineShoulderY: m.shoulderMidY,
        baselineShoulderWidth: m.shoulderWidth
      };
    }
    if (!widthOk || !headOk) {
      this.stableSec = Math.max(0, this.stableSec - dtSec * 0.5);
      return {
        ready: false,
        progress: this.stableSec / this.requiredSec,
        message: m.shoulderWidth > 0.56 ? '请稍微往后退半步' : '请让头部与双肩完整入镜',
        baselineShoulderY: m.shoulderMidY,
        baselineShoulderWidth: m.shoulderWidth
      };
    }

    this.stableSec = Math.min(this.requiredSec, this.stableSec + dtSec);
    this.sumY += m.shoulderMidY;
    this.sumW += m.shoulderWidth;
    this.samples += 1;
    const ready = this.stableSec >= this.requiredSec;
    return {
      ready,
      progress: this.stableSec / this.requiredSec,
      message: ready ? '站位已就绪' : '保持自然站立，正在校准基线',
      baselineShoulderY: this.sumY / Math.max(1, this.samples),
      baselineShoulderWidth: this.sumW / Math.max(1, this.samples)
    };
  }
}

export function createExerciseEvaluator(
  exerciseId: string,
  strictness: StrictnessLevel = 'gentle',
  silentJumpMode = true,
  initialBaseline?: { shoulderY?: number; shoulderWidth?: number }
): ExerciseEvaluator {
  const sf = strictFactor(strictness);
  let smoothed = 0;
  let initialized = false;
  let baseShoulderY = initialBaseline?.shoulderY ?? 0;
  let baseShoulderW = initialBaseline?.shoulderWidth ?? 0;
  let liveMaxSW = initialBaseline?.shoulderWidth ?? 0;
  let baseNoseShoulderDist = 0;
  let stage: 'idle' | 'engaged' | 'left' | 'right' = 'idle';
  let lastSide: 'none' | 'left' | 'right' = 'none';
  let neutralHoldSec = 0;
  let cooldownSec = 0;
  let rollPhase = 0;
  let lwStage: 'down' | 'up' = 'down';
  let rwStage: 'down' | 'up' = 'down';

  const ema = (val: number, alpha = 0.35): number => {
    if (!initialized) {
      smoothed = val;
      initialized = true;
    } else {
      smoothed = smoothed * (1 - alpha) + val * alpha;
    }
    return smoothed;
  };

  const reset = () => {
    smoothed = 0;
    initialized = false;
    stage = 'idle';
    lastSide = 'none';
    neutralHoldSec = 0;
    cooldownSec = 0;
    rollPhase = 0;
    lwStage = 'down';
    rwStage = 'down';
    baseNoseShoulderDist = 0;
    baseShoulderY = initialBaseline?.shoulderY ?? 0;
    baseShoulderW = initialBaseline?.shoulderWidth ?? 0;
    liveMaxSW = initialBaseline?.shoulderWidth ?? 0;
  };

  const update = (landmarks: NormalizedLandmark[] | null, dtSec: number): EvaluationTick => {
    const m = coreMetrics(landmarks);
    if (!m) {
      return { personPresent: false, repDelta: 0, holdDeltaSec: 0, inTargetPose: false, hint: '未检测到身影，回到镜头后自动继续' };
    }

    if (cooldownSec > 0) cooldownSec = Math.max(0, cooldownSec - dtSec);

    // Independently initialize every baseline metric so pre-calibrated standing baselines never leave nose-shoulder unset
    if (baseShoulderY === 0) baseShoulderY = m.shoulderMidY;
    if (baseShoulderW === 0) baseShoulderW = m.shoulderWidth;
    if (liveMaxSW === 0) liveMaxSW = m.shoulderWidth;
    if (baseNoseShoulderDist === 0) {
      baseNoseShoulderDist = Math.max(0.06, m.shoulderMidY - m.nose.y);
    }

    // Track recent frontal shoulder span gently so stepping closer/farther never freezes normalization
    liveMaxSW = Math.max(liveMaxSW * (1 - Math.min(0.02, dtSec * 0.04)), m.shoulderWidth);
    const sw = Math.max(0.10, liveMaxSW || baseShoulderW || m.shoulderWidth);

    switch (exerciseId) {
      case 'neck_turn': {
        // Continuous bilateral head turn: turning smoothly Left -> Right -> Left counts every turn without dead-center pause
        const bothEars = isVis(m.lear, 0.25) && isVis(m.rear, 0.25);
        const earMidX = bothEars ? (m.lear.x + m.rear.x) * 0.5 : m.shoulderMidX;
        const rawYaw = bothEars
          ? ((m.nose.x - m.shoulderMidX) * 0.55 + (m.nose.x - earMidX) * 0.45) / sw
          : (m.nose.x - m.shoulderMidX) / sw;
        const yaw = ema(rawYaw, 0.42);
        const thresh = 0.072 * sf;
        const neutral = 0.026 * sf;

        if (Math.abs(yaw) < neutral) {
          neutralHoldSec += dtSec;
          if (neutralHoldSec >= 0.22) lastSide = 'none';
        } else {
          neutralHoldSec = 0;
        }

        if (yaw > thresh && lastSide !== 'right' && cooldownSec <= 0) {
          lastSide = 'right';
          cooldownSec = 0.24;
          return { personPresent: true, repDelta: 1, holdDeltaSec: 0, inTargetPose: true, hint: '转头流畅，继续转向另一侧' };
        }
        if (yaw < -thresh && lastSide !== 'left' && cooldownSec <= 0) {
          lastSide = 'left';
          cooldownSec = 0.24;
          return { personPresent: true, repDelta: 1, holdDeltaSec: 0, inTargetPose: true, hint: '转头流畅，继续转向另一侧' };
        }
        return { personPresent: true, repDelta: 0, holdDeltaSec: 0, inTargetPose: Math.abs(yaw) > thresh * 0.75, hint: '双肩放松，缓慢向左右两侧转头' };
      }

      case 'neck_tilt': {
        const p1 = isVis(m.le, 0.25) ? m.le : m.lear;
        const p2 = isVis(m.re, 0.25) ? m.re : m.rear;
        const deg = p1 && p2 ? Math.abs((Math.atan2(p2.y - p1.y, p2.x - p1.x) * 180) / Math.PI) : 0;
        const normDeg = deg > 90 ? 180 - deg : deg;
        const angle = ema(normDeg, 0.35);
        const inPose = angle >= 10.5 * sf;
        return {
          personPresent: true,
          repDelta: 0,
          holdDeltaSec: inPose ? dtSec : 0,
          inTargetPose: inPose,
          hint: inPose ? '保持住，感受颈侧轻柔拉伸' : '耳朵轻轻倒向一侧肩膀'
        };
      }

      case 'neck_up': {
        const earMidY = isVis(m.lear, 0.25) && isVis(m.rear, 0.25) ? (m.lear.y + m.rear.y) * 0.5 : m.nose.y + 0.03;
        const pitchRatio = ema((earMidY - m.nose.y) / sw, 0.35);
        const noseRise = (m.shoulderMidY - m.nose.y) / Math.max(0.06, baseNoseShoulderDist);
        const inPose = pitchRatio >= 0.048 * sf || noseRise >= 1 + 0.12 * sf;
        return {
          personPresent: true,
          repDelta: 0,
          holdDeltaSec: inPose ? dtSec : 0,
          inTargetPose: inPose,
          hint: inPose ? '保持抬头，放松颈前侧' : '下巴微微抬起看向斜上方'
        };
      }

      case 'shoulder_shrug': {
        const curGap = Math.max(0.05, m.shoulderMidY - m.nose.y);
        // Adapt resting baseline slowly while relaxed so chair adjustments never lock out reps
        if (stage === 'idle' && curGap > baseNoseShoulderDist * 0.96) {
          baseNoseShoulderDist = baseNoseShoulderDist * 0.97 + curGap * 0.03;
        }
        const gapRatio = ema(curGap / Math.max(0.06, baseNoseShoulderDist), 0.42);
        const liftThresh = 1 - 0.10 * sf;
        const relaxThresh = 1 - 0.035 * sf;
        if (stage === 'idle' && gapRatio < liftThresh && cooldownSec <= 0) {
          stage = 'engaged';
          return { personPresent: true, repDelta: 0, holdDeltaSec: 0, inTargetPose: true, hint: '很好，呼气慢慢沉肩放松' };
        }
        if (stage === 'engaged' && gapRatio > relaxThresh) {
          stage = 'idle';
          cooldownSec = 0.22;
          return { personPresent: true, repDelta: 1, holdDeltaSec: 0, inTargetPose: false, hint: '完成 1 次，继续保持节律' };
        }
        return { personPresent: true, repDelta: 0, holdDeltaSec: 0, inTargetPose: stage === 'engaged', hint: '双肩向上轻耸靠近耳朵' };
      }

      case 'shoulder_roll': {
        const curGap = Math.max(0.05, m.shoulderMidY - m.nose.y);
        if (rollPhase === 0 && curGap > baseNoseShoulderDist * 0.97) {
          baseNoseShoulderDist = baseNoseShoulderDist * 0.97 + curGap * 0.03;
        }
        const gapRatio = ema(curGap / Math.max(0.06, baseNoseShoulderDist), 0.38);
        const upThresh = 1 - 0.065 * sf;
        const downThresh = 1 - 0.02 * sf;
        if (rollPhase === 0 && gapRatio < upThresh && cooldownSec <= 0) {
          rollPhase = 1;
        } else if (rollPhase === 1 && gapRatio > downThresh) {
          rollPhase = 0;
          cooldownSec = 0.28;
          return { personPresent: true, repDelta: 1, holdDeltaSec: 0, inTargetPose: true, hint: '绕环很流畅，继续保持' };
        }
        return { personPresent: true, repDelta: 0, holdDeltaSec: 0, inTargetPose: rollPhase === 1, hint: '双肩柔和画圆绕环' };
      }

      case 'chest_open': {
        const elbowSpan = isVis(m.lelbow, 0.25) && isVis(m.relbow, 0.25) ? dist2d(m.lelbow, m.relbow) / sw : 1.0;
        const wristSpan = isVis(m.lw, 0.25) && isVis(m.rw, 0.25) ? dist2d(m.lw, m.rw) / sw : 1.0;
        const span = ema(Math.max(elbowSpan, wristSpan * 0.92), 0.35);
        const inPose = span >= 1.32 * sf || (elbowSpan >= 1.18 * sf && wristSpan >= 1.32 * sf);
        return {
          personPresent: true,
          repDelta: 0,
          holdDeltaSec: inPose ? dtSec : 0,
          inTargetPose: inPose,
          hint: inPose ? '胸口打开得很棒，保持住' : '双肘向两侧打开轻夹肩胛骨'
        };
      }

      case 'overhead_stretch': {
        const lwUp = isVis(m.lw, 0.25) && m.lw.y < m.nose.y + 0.06 * sw;
        const rwUp = isVis(m.rw, 0.25) && m.rw.y < m.nose.y + 0.06 * sw;
        const elbowsUp =
          isVis(m.lelbow, 0.25) &&
          isVis(m.relbow, 0.25) &&
          m.lelbow.y < m.shoulderMidY - 0.08 * sw &&
          m.relbow.y < m.shoulderMidY - 0.08 * sw;
        const inPose = (lwUp && rwUp) || elbowsUp;
        return {
          personPresent: true,
          repDelta: 0,
          holdDeltaSec: inPose ? dtSec : 0,
          inTargetPose: inPose,
          hint: inPose ? '保持向上拉长脊柱，深呼吸' : '双手举过头顶向上伸展'
        };
      }

      case 'seated_side':
      case 'standing_side': {
        const shoulderTiltDeg = Math.abs((Math.atan2(m.rs.y - m.ls.y, m.rs.x - m.ls.x) * 180) / Math.PI);
        const normTilt = shoulderTiltDeg > 90 ? 180 - shoulderTiltDeg : shoulderTiltDeg;
        const tilt = ema(normTilt, 0.35);
        const oneArmHigh =
          (isVis(m.lw, 0.25) && m.lw.y < m.nose.y + 0.08 * sw) ||
          (isVis(m.rw, 0.25) && m.rw.y < m.nose.y + 0.08 * sw);
        const inPose = tilt >= 8.5 * sf || (oneArmHigh && tilt >= 5.5 * sf);
        return {
          personPresent: true,
          repDelta: 0,
          holdDeltaSec: inPose ? dtSec : 0,
          inTargetPose: inPose,
          hint: inPose ? '保持侧腰伸展，放松肩颈' : '单臂上举向对侧轻轻弯腰'
        };
      }

      case 'arm_cross_stretch': {
        // Mirror-invariant cross-body arm detection: either wrist crossing midline at chest/shoulder height or hooking close
        const dirLR = Math.sign(m.rs.x - m.ls.x) || 1;
        const lwVis = isVis(m.lw, 0.25);
        const rwVis = isVis(m.rw, 0.25);
        const leftCrossed =
          lwVis &&
          (m.lw.x - m.shoulderMidX) * dirLR > 0.05 * sw * sf &&
          m.lw.y < m.shoulderMidY + 0.52 * sw;
        const rightCrossed =
          rwVis &&
          (m.rw.x - m.shoulderMidX) * -dirLR > 0.05 * sw * sf &&
          m.rw.y < m.shoulderMidY + 0.52 * sw;
        const wristsHooked =
          lwVis &&
          rwVis &&
          dist2d(m.lw, m.rw) < 0.78 * sw / sf &&
          (m.lw.y + m.rw.y) * 0.5 < m.shoulderMidY + 0.48 * sw;
        const inPose = leftCrossed || rightCrossed || wristsHooked;
        return {
          personPresent: true,
          repDelta: 0,
          holdDeltaSec: inPose ? dtSec : 0,
          inTargetPose: inPose,
          hint: inPose ? '保持肩后侧舒展，到半程记得换边' : '单臂水平横跨胸前，另一侧小臂轻勾轻拉'
        };
      }

      case 'triceps_stretch': {
        const leHigh = isVis(m.lelbow, 0.25) && m.lelbow.y < m.nose.y + 0.14 * sw;
        const reHigh = isVis(m.relbow, 0.25) && m.relbow.y < m.nose.y + 0.14 * sw;
        const wristNearHead =
          (isVis(m.lw, 0.22) && m.lw.y < m.shoulderMidY + 0.04 * sw && Math.abs(m.lw.x - m.shoulderMidX) < 0.92 * sw) ||
          (isVis(m.rw, 0.22) && m.rw.y < m.shoulderMidY + 0.04 * sw && Math.abs(m.rw.x - m.shoulderMidX) < 0.92 * sw);
        const inPose = (leHigh || reHigh) && (wristNearHead || (leHigh && reHigh));
        return {
          personPresent: true,
          repDelta: 0,
          holdDeltaSec: inPose ? dtSec : 0,
          inTargetPose: inPose,
          hint: inPose ? '很好，感受上臂后侧拉伸，适时换边' : '单臂过头屈肘摸背，另一手轻扶肘部下压'
        };
      }

      case 'forearm_stretch': {
        const lwVis = isVis(m.lw, 0.25);
        const rwVis = isVis(m.rw, 0.25);
        const handsTogether = lwVis && rwVis && dist2d(m.lw, m.rw) < 0.68 * sw / sf;
        const avgY = lwVis && rwVis ? (m.lw.y + m.rw.y) * 0.5 : 1;
        const inChestBand = avgY > m.nose.y - 0.12 * sw && avgY < m.shoulderMidY + 0.72 * sw;
        const inPose = handsTogether && inChestBand;
        return {
          personPresent: true,
          repDelta: 0,
          holdDeltaSec: inPose ? dtSec : 0,
          inTargetPose: inPose,
          hint: inPose ? '保持手臂伸直轻拉手掌，感受前臂舒展' : '单臂前伸，另一手轻拉手指舒展小臂'
        };
      }

      case 'upper_back_stretch': {
        const lwVis = isVis(m.lw, 0.25);
        const rwVis = isVis(m.rw, 0.25);
        const handsClasped = lwVis && rwVis && dist2d(m.lw, m.rw) < 0.62 * sw / sf;
        const avgY = lwVis && rwVis ? (m.lw.y + m.rw.y) * 0.5 : 1;
        const raisedFront = avgY > m.nose.y - 0.16 * sw && avgY < m.shoulderMidY + 0.52 * sw;
        const inPose = handsClasped && raisedFront;
        return {
          personPresent: true,
          repDelta: 0,
          holdDeltaSec: inPose ? dtSec : 0,
          inTargetPose: inPose,
          hint: inPose ? '微含胸向前推掌，拉开肩胛骨之间' : '双手十指相扣在胸前向前推掌'
        };
      }

      case 'anterior_shoulder_stretch': {
        // Occluded-friendly behind-back chest opener: wrists naturally disappear behind torso in front webcam view
        const lwLowOrHidden = !isVis(m.lw, 0.48) || m.lw.y > m.shoulderMidY + 0.34 * sw;
        const rwLowOrHidden = !isVis(m.rw, 0.48) || m.rw.y > m.shoulderMidY + 0.34 * sw;
        const shouldersUpright = m.shoulderMidY - m.nose.y >= baseNoseShoulderDist * 0.78;
        const elbowsRelaxedLow =
          (!isVis(m.lelbow, 0.3) || m.lelbow.y > m.shoulderMidY + 0.04 * sw) &&
          (!isVis(m.relbow, 0.3) || m.relbow.y > m.shoulderMidY + 0.04 * sw);
        const inPose = lwLowOrHidden && rwLowOrHidden && shouldersUpright && elbowsRelaxedLow;
        return {
          personPresent: true,
          repDelta: 0,
          holdDeltaSec: inPose ? dtSec : 0,
          inTargetPose: inPose,
          hint: inPose ? '挺胸沉肩保持呼吸，充分打开肩前侧' : '坐姿双手轻扣于背后，抬头挺胸打开双肩'
        };
      }

      case 'shoulder_touch_twist': {
        const leUp = isVis(m.lelbow, 0.25) && m.lelbow.y < m.shoulderMidY - 0.04 * sw;
        const reUp = isVis(m.relbow, 0.25) && m.relbow.y < m.shoulderMidY - 0.04 * sw;
        const shoulderTiltDeg = Math.abs((Math.atan2(m.rs.y - m.ls.y, m.rs.x - m.ls.x) * 180) / Math.PI);
        const normTilt = shoulderTiltDeg > 90 ? 180 - shoulderTiltDeg : shoulderTiltDeg;
        const tilt = ema(normTilt, 0.35);
        const crossTouch =
          (isVis(m.lw, 0.25) && dist2d(m.lw, m.rs) < 0.72 * sw) ||
          (isVis(m.rw, 0.25) && dist2d(m.rw, m.ls) < 0.72 * sw);
        const inPose = (leUp || reUp) && (crossTouch || tilt >= 6.5 * sf);
        return {
          personPresent: true,
          repDelta: 0,
          holdDeltaSec: inPose ? dtSec : 0,
          inTargetPose: inPose,
          hint: inPose ? '保持侧向扭转呼吸，半程记得换边' : '一手过头摸对侧肩胛、一手胸前搭肩并向侧扭转'
        };
      }

      case 'squat': {
        // Gently adapt upright standing shoulderY while idle so shifting stance between exercises never breaks depth check
        const rawDip = (m.shoulderMidY - baseShoulderY) / sw;
        if (stage === 'idle' && Math.abs(rawDip) < 0.08) {
          baseShoulderY = baseShoulderY * 0.985 + m.shoulderMidY * 0.015;
        }
        const dip = ema((m.shoulderMidY - baseShoulderY) / sw, 0.42);
        const downThresh = 0.24 * sf;
        const upThresh = 0.09 * sf;
        if (stage === 'idle' && dip >= downThresh && cooldownSec <= 0) {
          stage = 'engaged';
          return { personPresent: true, repDelta: 0, holdDeltaSec: 0, inTargetPose: true, hint: '下蹲幅度到位，稳步起身' };
        }
        if (stage === 'engaged' && dip <= upThresh) {
          stage = 'idle';
          cooldownSec = 0.28;
          return { personPresent: true, repDelta: 1, holdDeltaSec: 0, inTargetPose: false, hint: '完成 1 次深蹲，节奏很稳' };
        }
        return {
          personPresent: true,
          repDelta: 0,
          holdDeltaSec: 0,
          inTargetPose: stage === 'engaged',
          hint: dip > downThresh * 0.55 ? '再稍微蹲低一点点' : '屈膝缓慢下蹲'
        };
      }

      case 'jumping_jack': {
        const lwY = isVis(m.lw, 0.2) ? m.lw.y : m.lelbow?.y ?? m.shoulderMidY + 0.2;
        const rwY = isVis(m.rw, 0.2) ? m.rw.y : m.relbow?.y ?? m.shoulderMidY + 0.2;
        const wristAvgY = ema((lwY + rwY) * 0.5, 0.45);
        const elbowsHigh =
          isVis(m.lelbow, 0.25) &&
          isVis(m.relbow, 0.25) &&
          (m.lelbow.y + m.relbow.y) * 0.5 < m.shoulderMidY - 0.04 * sw;
        const highThresh = m.nose.y + (silentJumpMode ? 0.15 : 0.08) * sw;
        const lowThresh = m.shoulderMidY + 0.07 * sw;
        if (stage === 'idle' && (wristAvgY < highThresh || elbowsHigh) && cooldownSec <= 0) {
          stage = 'engaged';
          return { personPresent: true, repDelta: 0, holdDeltaSec: 0, inTargetPose: true, hint: '双臂回落体侧' };
        }
        if (stage === 'engaged' && wristAvgY > lowThresh && !elbowsHigh) {
          stage = 'idle';
          cooldownSec = 0.2;
          return { personPresent: true, repDelta: 1, holdDeltaSec: 0, inTargetPose: false, hint: silentJumpMode ? '静音开合步很稳' : '开合跳节奏很棒' };
        }
        return { personPresent: true, repDelta: 0, holdDeltaSec: 0, inTargetPose: stage === 'engaged', hint: '双臂向上举过头顶开合' };
      }

      case 'high_knees': {
        const kneesVis = isVis(m.lknee, 0.4) && isVis(m.rknee, 0.4) && isVis(m.lhip, 0.4) && isVis(m.rhip, 0.4);
        let diff = 0;
        if (kneesVis) {
          diff = ema((m.rknee.y - m.lknee.y) / sw, 0.45);
        } else if (isVis(m.lelbow, 0.25) && isVis(m.relbow, 0.25)) {
          diff = ema((m.relbow.y - m.lelbow.y) / sw, 0.45);
        } else {
          diff = ema((m.rs.y - m.ls.y) / sw, 0.45);
        }
        const thresh = (kneesVis ? 0.16 : 0.10) * sf;
        if (diff > thresh && lastSide !== 'left' && cooldownSec <= 0) {
          lastSide = 'left';
          cooldownSec = 0.18;
          return { personPresent: true, repDelta: 1, holdDeltaSec: 0, inTargetPose: true, hint: '换另一侧抬腿摆臂' };
        }
        if (diff < -thresh && lastSide !== 'right' && cooldownSec <= 0) {
          lastSide = 'right';
          cooldownSec = 0.18;
          return { personPresent: true, repDelta: 1, holdDeltaSec: 0, inTargetPose: true, hint: '保持轻快踏步节奏' };
        }
        return { personPresent: true, repDelta: 0, holdDeltaSec: 0, inTargetPose: Math.abs(diff) > thresh * 0.7, hint: '原地交替高抬腿并自然摆臂' };
      }

      case 'arm_windmill': {
        // Track left & right arm revolutions independently so BOTH alternating 180-deg and synchronous windmills count smoothly
        const lwY = isVis(m.lw, 0.2) ? m.lw.y : m.lelbow?.y ?? m.shoulderMidY + 0.1;
        const rwY = isVis(m.rw, 0.2) ? m.rw.y : m.relbow?.y ?? m.shoulderMidY + 0.1;
        const upLine = m.shoulderMidY - 0.14 * sw * sf;
        const downLine = m.shoulderMidY + 0.06 * sw;

        let rep = 0;
        if (lwStage === 'down' && lwY < upLine) {
          lwStage = 'up';
        } else if (lwStage === 'up' && lwY > downLine) {
          lwStage = 'down';
          if (cooldownSec <= 0) {
            rep = 1;
            cooldownSec = 0.42;
          }
        }

        if (rwStage === 'down' && rwY < upLine) {
          rwStage = 'up';
        } else if (rwStage === 'up' && rwY > downLine) {
          rwStage = 'down';
          if (rep === 0 && cooldownSec <= 0) {
            rep = 1;
            cooldownSec = 0.42;
          }
        }

        const inActive = lwStage === 'up' || rwStage === 'up';
        return {
          personPresent: true,
          repDelta: rep,
          holdDeltaSec: 0,
          inTargetPose: inActive || rep > 0,
          hint: rep > 0 ? '手臂画圆很舒展' : '双臂伸展做大范围绕环'
        };
      }

      case 'standing_lunge': {
        const rawDip = (m.shoulderMidY - baseShoulderY) / sw;
        if (stage === 'idle' && Math.abs(rawDip) < 0.06) {
          baseShoulderY = baseShoulderY * 0.985 + m.shoulderMidY * 0.015;
        }
        const dip = ema((m.shoulderMidY - baseShoulderY) / sw, 0.42);
        const downThresh = 0.18 * sf;
        const upThresh = 0.07 * sf;
        if (stage === 'idle' && dip >= downThresh && cooldownSec <= 0) {
          stage = 'engaged';
          return { personPresent: true, repDelta: 0, holdDeltaSec: 0, inTargetPose: true, hint: '保持躯干挺直，起身换腿' };
        }
        if (stage === 'engaged' && dip <= upThresh) {
          stage = 'idle';
          cooldownSec = 0.30;
          return { personPresent: true, repDelta: 1, holdDeltaSec: 0, inTargetPose: false, hint: '完成 1 次弓步，换另一侧' };
        }
        return { personPresent: true, repDelta: 0, holdDeltaSec: 0, inTargetPose: stage === 'engaged', hint: '单脚前迈轻蹲再稳步起身' };
      }

      case 'torso_twist': {
        // Multi-signal SIGNED bilateral twist detector: smoothly counts continuous Left -> Right -> Left twists without dead-center stalls
        const torsoCenterX =
          isVis(m.lhip, 0.35) && isVis(m.rhip, 0.35) ? (m.lhip.x + m.rhip.x) * 0.5 : m.shoulderMidX;

        const armXs: number[] = [];
        if (isVis(m.lw, 0.25)) armXs.push(m.lw.x);
        if (isVis(m.rw, 0.25)) armXs.push(m.rw.x);
        if (isVis(m.lelbow, 0.25)) armXs.push(m.lelbow.x);
        if (isVis(m.relbow, 0.25)) armXs.push(m.relbow.x);
        const armMidX = armXs.length > 0 ? armXs.reduce((a, b) => a + b, 0) / armXs.length : torsoCenterX;
        const armShift = (armMidX - torsoCenterX) / sw;

        const headShift = (m.nose.x - torsoCenterX) / sw;
        const hasZ = typeof m.ls.z === 'number' && typeof m.rs.z === 'number';
        const zYaw = hasZ ? clampVal(((m.ls.z as number) - (m.rs.z as number)) / Math.max(0.14, sw), -1.2, 1.2) : 0;

        // Combine signed signals (arms sweeping across chest + head turning with torso + 3D shoulder depth yaw)
        const signedRaw = armShift * 0.7 + headShift * 0.25 + zYaw * 0.35;
        const signedTwist = ema(signedRaw, 0.45);
        const widthDrop = 1 - Math.abs(m.ls.x - m.rs.x) / sw;

        const signedThresh = 0.13 * sf;
        const neutralSigned = 0.045 * sf;

        // Re-arm same-side twist only if user deliberately settles back at center
        if (Math.abs(signedTwist) < neutralSigned && widthDrop < 0.08 * sf) {
          neutralHoldSec += dtSec;
          if (neutralHoldSec >= 0.22) lastSide = 'none';
        } else {
          neutralHoldSec = 0;
        }

        // Determine twist side cleanly from signed score (or shoulder narrowing paired with direction sign)
        const narrowTwistRight = widthDrop >= 0.15 * sf && signedTwist >= 0.03;
        const narrowTwistLeft = widthDrop >= 0.15 * sf && signedTwist <= -0.03;

        if ((signedTwist > signedThresh || narrowTwistRight) && lastSide !== 'right' && cooldownSec <= 0) {
          lastSide = 'right';
          cooldownSec = 0.24;
          return { personPresent: true, repDelta: 1, holdDeltaSec: 0, inTargetPose: true, hint: '转体连贯很棒，继续转向另一侧' };
        }
        if ((signedTwist < -signedThresh || narrowTwistLeft) && lastSide !== 'left' && cooldownSec <= 0) {
          lastSide = 'left';
          cooldownSec = 0.24;
          return { personPresent: true, repDelta: 1, holdDeltaSec: 0, inTargetPose: true, hint: '转体连贯很棒，继续转向另一侧' };
        }
        return {
          personPresent: true,
          repDelta: 0,
          holdDeltaSec: 0,
          inTargetPose: Math.abs(signedTwist) > signedThresh * 0.7 || widthDrop >= 0.12 * sf,
          hint: '双臂屈于胸前，连贯向左右两侧转体'
        };
      }

      case 'calf_raise': {
        // Gently track settled standing floor baseline while idle so stepping forward/back never breaks lift detection
        const rawLift = (baseShoulderY - m.shoulderMidY) / sw;
        if (stage === 'idle' && Math.abs(rawLift) < 0.03) {
          baseShoulderY = baseShoulderY * 0.98 + m.shoulderMidY * 0.02;
        } else if (stage === 'idle' && rawLift < -0.04) {
          // User settled lower than old baseline -> re-baseline faster
          baseShoulderY = baseShoulderY * 0.90 + m.shoulderMidY * 0.10;
        }
        const lift = ema((baseShoulderY - m.shoulderMidY) / sw, 0.45);
        const upThresh = 0.055 * sf;
        const downThresh = 0.018 * sf;
        if (stage === 'idle' && lift >= upThresh && cooldownSec <= 0) {
          stage = 'engaged';
          return { personPresent: true, repDelta: 0, holdDeltaSec: 0, inTargetPose: true, hint: '缓慢放下脚跟' };
        }
        if (stage === 'engaged' && lift <= downThresh) {
          stage = 'idle';
          cooldownSec = 0.20;
          return { personPresent: true, repDelta: 1, holdDeltaSec: 0, inTargetPose: false, hint: '连续提踵很稳' };
        }
        return { personPresent: true, repDelta: 0, holdDeltaSec: 0, inTargetPose: stage === 'engaged', hint: '双脚跟向上踮起再回落' };
      }

      case 'w_back_pull': {
        const lwY = isVis(m.lw, 0.2) ? m.lw.y : m.shoulderMidY;
        const rwY = isVis(m.rw, 0.2) ? m.rw.y : m.shoulderMidY;
        const leY = isVis(m.lelbow, 0.2) ? m.lelbow.y : m.shoulderMidY + 0.12;
        const reY = isVis(m.relbow, 0.2) ? m.relbow.y : m.shoulderMidY + 0.12;
        const wristAvgY = (lwY + rwY) * 0.5;
        const elbowAvgY = (leY + reY) * 0.5;
        const highPos = wristAvgY < m.nose.y + 0.10 * sw || elbowAvgY < m.shoulderMidY - 0.06 * sw;
        const pulledDown = elbowAvgY > m.shoulderMidY + 0.01 * sw * sf && wristAvgY > m.nose.y + 0.10 * sw * sf;
        if (stage === 'idle' && highPos && cooldownSec <= 0) {
          stage = 'engaged';
          return { personPresent: true, repDelta: 0, holdDeltaSec: 0, inTargetPose: true, hint: '屈肘下拉夹紧背部呈 W 字' };
        }
        if (stage === 'engaged' && pulledDown) {
          stage = 'idle';
          cooldownSec = 0.28;
          return { personPresent: true, repDelta: 1, holdDeltaSec: 0, inTargetPose: false, hint: '夹背到位，再次高举双臂' };
        }
        return { personPresent: true, repDelta: 0, holdDeltaSec: 0, inTargetPose: stage === 'engaged', hint: '双臂高举再屈肘下拉夹背' };
      }

      case 'cross_knee': {
        // Mirror-invariant vertical crunch asymmetry: Left elbow dropping down (+) pairs constructively with Right knee lifting up (+)
        const elbowAsym =
          isVis(m.lelbow, 0.25) && isVis(m.relbow, 0.25) ? (m.lelbow.y - m.relbow.y) / sw : 0;
        const kneeAsym =
          isVis(m.lknee, 0.35) && isVis(m.rknee, 0.35) ? (m.lknee.y - m.rknee.y) / sw : 0;
        const shoulderTilt = (m.ls.y - m.rs.y) / sw;
        const metric = ema(elbowAsym * 0.65 + kneeAsym * 0.55 + shoulderTilt * 0.35, 0.44);
        const thresh = 0.14 * sf;

        if (metric > thresh && lastSide !== 'left' && cooldownSec <= 0) {
          lastSide = 'left';
          cooldownSec = 0.24;
          return { personPresent: true, repDelta: 1, holdDeltaSec: 0, inTargetPose: true, hint: '换另一侧肘膝靠近' };
        }
        if (metric < -thresh && lastSide !== 'right' && cooldownSec <= 0) {
          lastSide = 'right';
          cooldownSec = 0.24;
          return { personPresent: true, repDelta: 1, holdDeltaSec: 0, inTargetPose: true, hint: '核心发力，继续交替' };
        }
        return {
          personPresent: true,
          repDelta: 0,
          holdDeltaSec: 0,
          inTargetPose: Math.abs(metric) > thresh * 0.7,
          hint: '对侧手肘与抬膝斜向靠近'
        };
      }

      default:
        return { personPresent: true, repDelta: 0, holdDeltaSec: dtSec, inTargetPose: true, hint: '保持自然节奏跟练' };
    }
  };

  return { update, reset };
}

/* =====================================================================
   OFFLINE HAND & GESTURE EVALUATORS (MediaPipe 21-Point HandLandmarker)
   Covers all 7 wrist & hand-gesture exercises under 6th body part「手部」
   ===================================================================== */
const HLM = {
  WRIST: 0,
  THUMB_CMC: 1,
  THUMB_MCP: 2,
  THUMB_IP: 3,
  THUMB_TIP: 4,
  INDEX_MCP: 5,
  INDEX_PIP: 6,
  INDEX_TIP: 8,
  MIDDLE_MCP: 9,
  MIDDLE_PIP: 10,
  MIDDLE_TIP: 12,
  RING_MCP: 13,
  RING_PIP: 14,
  RING_TIP: 16,
  PINKY_MCP: 17,
  PINKY_PIP: 18,
  PINKY_TIP: 20
} as const;

function palmScaleOf(hand: NormalizedLandmark[]): number {
  return Math.max(0.05, dist2d(hand[HLM.WRIST], hand[HLM.MIDDLE_MCP]));
}

function isFingerExtended(hand: NormalizedLandmark[], mcp: number, pip: number, tip: number): boolean {
  const ps = palmScaleOf(hand);
  const dTip = dist2d(hand[HLM.WRIST], hand[tip]);
  const dPip = dist2d(hand[HLM.WRIST], hand[pip]);
  const dMcpTip = dist2d(hand[mcp], hand[tip]);
  return dTip > dPip * 1.10 && dMcpTip > ps * 0.54;
}

function isFingerCurled(hand: NormalizedLandmark[], mcp: number, pip: number, tip: number): boolean {
  const ps = palmScaleOf(hand);
  const dTip = dist2d(hand[HLM.WRIST], hand[tip]);
  const dPip = dist2d(hand[HLM.WRIST], hand[pip]);
  const dMcpTip = dist2d(hand[mcp], hand[tip]);
  return dTip < dPip * 1.16 || dMcpTip < ps * 0.62;
}

function isThumbExtended(hand: NormalizedLandmark[]): boolean {
  const ps = palmScaleOf(hand);
  const tipLen = dist2d(hand[HLM.THUMB_MCP], hand[HLM.THUMB_TIP]);
  const reachTip = dist2d(hand[HLM.PINKY_MCP], hand[HLM.THUMB_TIP]);
  const reachMcp = dist2d(hand[HLM.PINKY_MCP], hand[HLM.THUMB_MCP]);
  return tipLen > ps * 0.40 && reachTip > reachMcp * 1.05;
}

function palmNormalZ(hand: NormalizedLandmark[]): number {
  const ps = palmScaleOf(hand);
  const ux = hand[HLM.INDEX_MCP].x - hand[HLM.WRIST].x;
  const uy = hand[HLM.INDEX_MCP].y - hand[HLM.WRIST].y;
  const vx = hand[HLM.PINKY_MCP].x - hand[HLM.WRIST].x;
  const vy = hand[HLM.PINKY_MCP].y - hand[HLM.WRIST].y;
  return (ux * vy - uy * vx) / (ps * ps);
}

export function createHandExerciseEvaluator(
  exerciseId: string,
  strictness: StrictnessLevel = 'gentle'
): HandExerciseEvaluator {
  const sf = strictFactor(strictness);
  let smoothed = 0;
  let initialized = false;
  let baseMetric = 0;
  let hasBase = false;
  let stage: 'idle' | 'engaged' = 'idle';
  let lastSide: 'none' | 'left' | 'right' = 'none';
  let cycleHalfDone = false;
  let lastPalmSign: 0 | 1 | -1 = 0;
  let prevAngle: number | null = null;
  let accumArcRad = 0;
  let cooldownSec = 0;

  const ema = (val: number, alpha = 0.40): number => {
    if (!initialized) {
      smoothed = val;
      initialized = true;
    } else {
      smoothed = smoothed * (1 - alpha) + val * alpha;
    }
    return smoothed;
  };

  const reset = () => {
    smoothed = 0;
    initialized = false;
    baseMetric = 0;
    hasBase = false;
    stage = 'idle';
    lastSide = 'none';
    cycleHalfDone = false;
    lastPalmSign = 0;
    prevAngle = null;
    accumArcRad = 0;
    cooldownSec = 0;
  };

  const update = (hands: NormalizedLandmark[][], dtSec: number): EvaluationTick => {
    const validHands = (hands || []).filter((h) => h && h.length >= 21);
    if (validHands.length === 0) {
      return {
        personPresent: false,
        repDelta: 0,
        holdDeltaSec: 0,
        inTargetPose: false,
        hint: '请将手部举入摄像头画面中央'
      };
    }

    if (cooldownSec > 0) cooldownSec = Math.max(0, cooldownSec - dtSec);
    // Pick the most prominent hand (largest palm scale) as primary hand
    const hand = validHands.reduce((best, cur) => (palmScaleOf(cur) > palmScaleOf(best) ? cur : best), validHands[0]);
    const ps = palmScaleOf(hand);

    switch (exerciseId) {
      case 'wrist_side_bend': {
        // Full round-trip (left + right = 1 rep) matching the 9-rep wrist mobility guide
        const rawAng = Math.atan2(hand[HLM.MIDDLE_MCP].x - hand[HLM.WRIST].x, -(hand[HLM.MIDDLE_MCP].y - hand[HLM.WRIST].y));
        const ang = ema(rawAng, 0.42);
        if (!hasBase) {
          baseMetric = ang;
          hasBase = true;
        } else {
          baseMetric = baseMetric * 0.992 + ang * 0.008;
        }
        const delta = ang - baseMetric;
        const thresh = 0.21 * sf;

        if (delta > thresh && lastSide !== 'right' && cooldownSec <= 0) {
          const completedCycle = cycleHalfDone && lastSide === 'left';
          lastSide = 'right';
          cycleHalfDone = !completedCycle;
          cooldownSec = 0.24;
          return {
            personPresent: true,
            repDelta: completedCycle ? 1 : 0,
            holdDeltaSec: 0,
            inTargetPose: true,
            hint: completedCycle ? '完成 1 次左右偏摆，继续缓慢保持节奏' : '一侧偏摆到位，再缓慢偏向另一侧完成本次'
          };
        }
        if (delta < -thresh && lastSide !== 'left' && cooldownSec <= 0) {
          const completedCycle = cycleHalfDone && lastSide === 'right';
          lastSide = 'left';
          cycleHalfDone = !completedCycle;
          cooldownSec = 0.24;
          return {
            personPresent: true,
            repDelta: completedCycle ? 1 : 0,
            holdDeltaSec: 0,
            inTargetPose: true,
            hint: completedCycle ? '完成 1 次左右偏摆，继续缓慢保持节奏' : '一侧偏摆到位，再缓慢偏向另一侧完成本次'
          };
        }
        return {
          personPresent: true,
          repDelta: 0,
          holdDeltaSec: 0,
          inTargetPose: Math.abs(delta) > thresh * 0.72,
          hint: cycleHalfDone ? '很好，继续缓慢偏向另一侧极限位' : '握拳保持小臂稳定，缓慢向左右极限偏摆手腕'
        };
      }

      case 'wrist_up_down': {
        // Full round-trip (up + down = 1 rep) matching the 9-rep wrist flexion/extension guide
        const rawPitch = (hand[HLM.WRIST].y - hand[HLM.MIDDLE_MCP].y) / ps;
        const pitch = ema(rawPitch, 0.42);
        if (!hasBase) {
          baseMetric = pitch;
          hasBase = true;
        } else {
          baseMetric = baseMetric * 0.992 + pitch * 0.008;
        }
        const delta = pitch - baseMetric;
        const thresh = 0.21 * sf;

        if (delta > thresh && lastSide !== 'right' && cooldownSec <= 0) {
          const completedCycle = cycleHalfDone && lastSide === 'left';
          lastSide = 'right';
          cycleHalfDone = !completedCycle;
          cooldownSec = 0.24;
          return {
            personPresent: true,
            repDelta: completedCycle ? 1 : 0,
            holdDeltaSec: 0,
            inTargetPose: true,
            hint: completedCycle ? '完成 1 次上下屈伸，继续保持稳慢节奏' : '上抬到位，缓慢向下弯曲完成本次'
          };
        }
        if (delta < -thresh && lastSide !== 'left' && cooldownSec <= 0) {
          const completedCycle = cycleHalfDone && lastSide === 'right';
          lastSide = 'left';
          cycleHalfDone = !completedCycle;
          cooldownSec = 0.24;
          return {
            personPresent: true,
            repDelta: completedCycle ? 1 : 0,
            holdDeltaSec: 0,
            inTargetPose: true,
            hint: completedCycle ? '完成 1 次上下屈伸，继续保持稳慢节奏' : '下压到位，缓慢向上抬起完成本次'
          };
        }
        return {
          personPresent: true,
          repDelta: 0,
          holdDeltaSec: 0,
          inTargetPose: Math.abs(delta) > thresh * 0.72,
          hint: cycleHalfDone ? '很好，继续朝反方向屈伸到极限位' : '小臂放平固定，握拳缓慢上下屈伸手腕'
        };
      }

      case 'palm_arch_find': {
        const extCount =
          (isThumbExtended(hand) ? 1 : 0) +
          (isFingerExtended(hand, HLM.INDEX_MCP, HLM.INDEX_PIP, HLM.INDEX_TIP) ? 1 : 0) +
          (isFingerExtended(hand, HLM.MIDDLE_MCP, HLM.MIDDLE_PIP, HLM.MIDDLE_TIP) ? 1 : 0) +
          (isFingerExtended(hand, HLM.RING_MCP, HLM.RING_PIP, HLM.RING_TIP) ? 1 : 0) +
          (isFingerExtended(hand, HLM.PINKY_MCP, HLM.PINKY_PIP, HLM.PINKY_TIP) ? 1 : 0);
        const spread = dist2d(hand[HLM.INDEX_TIP], hand[HLM.PINKY_TIP]) / ps;
        const inPose = extCount >= 4 && spread >= 0.78 * sf;
        return {
          personPresent: true,
          repDelta: 0,
          holdDeltaSec: inPose ? dtSec : 0,
          inTargetPose: inPose,
          hint: inPose ? '保持五指平直张开，感受掌心轻提发力' : '请将五指平直张开，让掌心与指节上提'
        };
      }

      case 'palm_arch_cup': {
        const cx = (hand[0].x + hand[5].x + hand[9].x + hand[13].x + hand[17].x) / 5;
        const cy = (hand[0].y + hand[5].y + hand[9].y + hand[13].y + hand[17].y) / 5;
        const center = { x: cx, y: cy };
        const tipMean =
          (dist2d(hand[4], center) +
            dist2d(hand[8], center) +
            dist2d(hand[12], center) +
            dist2d(hand[16], center) +
            dist2d(hand[20], center)) /
          (5 * ps);
        const ratio = ema(tipMean, 0.42);
        const openThresh = 0.90 + (sf - 1) * 0.08;
        const cupThresh = 0.78 - (sf - 1) * 0.08;

        if (stage === 'idle' && ratio < cupThresh && cooldownSec <= 0) {
          stage = 'engaged';
          return { personPresent: true, repDelta: 0, holdDeltaSec: 0, inTargetPose: true, hint: '聚拢到位，舒展张开五指' };
        }
        if (stage === 'engaged' && ratio > openThresh) {
          stage = 'idle';
          cooldownSec = 0.24;
          return { personPresent: true, repDelta: 1, holdDeltaSec: 0, inTargetPose: false, hint: '完成 1 次收伞聚掌弓，继续保持' };
        }
        return {
          personPresent: true,
          repDelta: 0,
          holdDeltaSec: 0,
          inTargetPose: stage === 'engaged',
          hint: '掌心面向镜头，如收伞般向劳宫穴聚拢五指'
        };
      }

      case 'gesture_six_spiral': {
        const thumbOut = isThumbExtended(hand);
        const pinkyOut = isFingerExtended(hand, HLM.PINKY_MCP, HLM.PINKY_PIP, HLM.PINKY_TIP);
        const midCurled =
          (isFingerCurled(hand, HLM.INDEX_MCP, HLM.INDEX_PIP, HLM.INDEX_TIP) ? 1 : 0) +
          (isFingerCurled(hand, HLM.MIDDLE_MCP, HLM.MIDDLE_PIP, HLM.MIDDLE_TIP) ? 1 : 0) +
          (isFingerCurled(hand, HLM.RING_MCP, HLM.RING_PIP, HLM.RING_TIP) ? 1 : 0);
        const isSix = thumbOut && pinkyOut && midCurled >= 2;

        if (!isSix) {
          return {
            personPresent: true,
            repDelta: 0,
            holdDeltaSec: 0,
            inTargetPose: false,
            hint: '请伸直大拇指与小拇指、收拢中间三指，比出“6”字'
          };
        }

        const normalZ = ema(palmNormalZ(hand), 0.45);
        const flipThresh = 0.14 * sf;
        const curSign: 0 | 1 | -1 = normalZ > flipThresh ? 1 : normalZ < -flipThresh ? -1 : 0;

        if (curSign !== 0) {
          if (lastPalmSign === 0) {
            lastPalmSign = curSign;
          } else if (curSign !== lastPalmSign && cooldownSec <= 0) {
            lastPalmSign = curSign;
            cooldownSec = 0.28;
            if (!cycleHalfDone) {
              cycleHalfDone = true;
              return {
                personPresent: true,
                repDelta: 0,
                holdDeltaSec: 0,
                inTargetPose: true,
                hint: '半圈螺旋到位，偏腕绕另一指再旋 180 度完成本次'
              };
            }
            cycleHalfDone = false;
            return {
              personPresent: true,
              repDelta: 1,
              holdDeltaSec: 0,
              inTargetPose: true,
              hint: '完成 1 轮六字螺旋，继续平稳保持手型'
            };
          }
        }

        return {
          personPresent: true,
          repDelta: 0,
          holdDeltaSec: 0,
          inTargetPose: true,
          hint: '“6”字手势已就位，绕大拇指与小拇指中轴旋转掌心正反'
        };
      }

      case 'gesture_eight_resist': {
        // Check if any visible hand forms Chinese "8" (thumb + index straight wide tiger mouth, 3 curled)
        const eightHand = validHands.find((h) => {
          const hps = palmScaleOf(h);
          const idxOut = isFingerExtended(h, HLM.INDEX_MCP, HLM.INDEX_PIP, HLM.INDEX_TIP);
          const thOut = isThumbExtended(h);
          const othersCurled =
            (isFingerCurled(h, HLM.MIDDLE_MCP, HLM.MIDDLE_PIP, HLM.MIDDLE_TIP) ? 1 : 0) +
            (isFingerCurled(h, HLM.RING_MCP, HLM.RING_PIP, HLM.RING_TIP) ? 1 : 0) +
            (isFingerCurled(h, HLM.PINKY_MCP, HLM.PINKY_PIP, HLM.PINKY_TIP) ? 1 : 0);
          const tigerMouth = dist2d(h[HLM.THUMB_TIP], h[HLM.INDEX_TIP]) / hps;
          return idxOut && thOut && othersCurled >= 2 && tigerMouth >= 0.78 * sf;
        });

        const inPose = Boolean(eightHand);
        const twoHands = validHands.length >= 2;
        return {
          personPresent: true,
          repDelta: 0,
          holdDeltaSec: inPose ? dtSec : 0,
          inTargetPose: inPose,
          hint: inPose
            ? twoHands
              ? '双手温和对抗发力中，保持食指平直'
              : '“8”字手势到位，另一手可轻推拇指根部对抗保持'
            : '伸直食指与大拇指撑满虎口比“8”，其余三指收拢'
        };
      }

      case 'gesture_eight_circle': {
        const idxOut = isFingerExtended(hand, HLM.INDEX_MCP, HLM.INDEX_PIP, HLM.INDEX_TIP);
        const othersCurled =
          (isFingerCurled(hand, HLM.MIDDLE_MCP, HLM.MIDDLE_PIP, HLM.MIDDLE_TIP) ? 1 : 0) +
          (isFingerCurled(hand, HLM.RING_MCP, HLM.RING_PIP, HLM.RING_TIP) ? 1 : 0) +
          (isFingerCurled(hand, HLM.PINKY_MCP, HLM.PINKY_PIP, HLM.PINKY_TIP) ? 1 : 0);

        if (!idxOut || othersCurled < 2) {
          prevAngle = null;
          return {
            personPresent: true,
            repDelta: 0,
            holdDeltaSec: 0,
            inTargetPose: false,
            hint: '请保持“8”字手势：食指伸直稳固、其余三指收拢'
          };
        }

        // Track thumb tip polar orbit around thumb CMC/MCP base
        const baseX = (hand[HLM.THUMB_CMC].x + hand[HLM.THUMB_MCP].x) * 0.5;
        const baseY = (hand[HLM.THUMB_CMC].y + hand[HLM.THUMB_MCP].y) * 0.5;
        const radius = Math.hypot(hand[HLM.THUMB_TIP].x - baseX, hand[HLM.THUMB_TIP].y - baseY) / ps;
        const curAng = Math.atan2(hand[HLM.THUMB_TIP].y - baseY, hand[HLM.THUMB_TIP].x - baseX);

        if (prevAngle !== null && radius > 0.22) {
          let dAng = curAng - prevAngle;
          while (dAng > Math.PI) dAng -= Math.PI * 2;
          while (dAng < -Math.PI) dAng += Math.PI * 2;
          if (Math.abs(dAng) > 0.025 && Math.abs(dAng) < 1.35) {
            accumArcRad += Math.abs(dAng);
          }
        }
        prevAngle = curAng;

        const lapRad = 4.6 * sf;
        if (accumArcRad >= lapRad && cooldownSec <= 0) {
          accumArcRad -= lapRad;
          cooldownSec = 0.25;
          return {
            personPresent: true,
            repDelta: 1,
            holdDeltaSec: 0,
            inTargetPose: true,
            hint: '拇指画圆很流畅，顺逆时针都可匀速练习'
          };
        }

        return {
          personPresent: true,
          repDelta: 0,
          holdDeltaSec: 0,
          inTargetPose: true,
          hint: '食指保持稳固不动，大拇指绕指节匀速画圈'
        };
      }

      default:
        return { personPresent: true, repDelta: 0, holdDeltaSec: dtSec, inTargetPose: true, hint: '保持手部清晰入镜跟练' };
    }
  };

  return { update, reset };
}
