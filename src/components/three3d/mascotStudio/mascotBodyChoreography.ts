import * as THREE from 'three';
import {
  createOrbitSceneHandle,
  lerp,
  pulse,
  smoothstep,
  type StudioLightsController,
  type StudioOrbit,
  type StudioSceneHandle,
  type StudioThemeMode,
} from './mascotMaterials';
import { createQuaterniusMascotRig, type QuaterniusMascotRig } from './mascotRig';

export interface MascotBodyChoreographySpec {
  cycleSec: number;
  defaultOrbit: StudioOrbit;
  buildGuides?: (
    rig: QuaterniusMascotRig,
    disposables: Array<{ dispose: () => void }>,
  ) => {
    update: (t: number, visible: boolean) => void;
  };
  update: (rig: QuaterniusMascotRig, t: number) => void;
}

// Natural resting arm directions for the chubby Quaternius mascot
const REST_UR = new THREE.Vector3(-0.46, -0.84, 0.28).normalize();
const REST_LR = new THREE.Vector3(-0.24, -0.78, 0.58).normalize();
const REST_UL = new THREE.Vector3(0.46, -0.84, 0.28).normalize();
const REST_LL = new THREE.Vector3(0.24, -0.78, 0.58).normalize();

const STAND_UR = new THREE.Vector3(-0.38, -0.90, 0.20).normalize();
const STAND_LR = new THREE.Vector3(-0.22, -0.92, 0.32).normalize();
const STAND_UL = new THREE.Vector3(0.38, -0.90, 0.20).normalize();
const STAND_LL = new THREE.Vector3(0.22, -0.92, 0.32).normalize();

const LEG_DOWN_R = new THREE.Vector3(-0.08, -0.98, 0.16).normalize();
const LEG_DOWN_L = new THREE.Vector3(0.08, -0.98, 0.16).normalize();

const uR = new THREE.Vector3();
const lR = new THREE.Vector3();
const uL = new THREE.Vector3();
const lL = new THREE.Vector3();
const tR = new THREE.Vector3();
const sR = new THREE.Vector3();
const tL = new THREE.Vector3();
const sL = new THREE.Vector3();

function setBaseBreath(r: QuaterniusMascotRig, t: number, standing = false) {
  r.resetPose();
  const breath = Math.sin(t * Math.PI * 2);
  r.setBodyOffset(0, breath * 0.022, 0);
  r.rotateBoneWorld('Abdomen', -0.015 + breath * 0.016, 0, 0);
  r.rotateBoneWorld('Torso', 0.012 + breath * 0.020, 0, 0);
  if (standing) {
    r.poseArm(-1, STAND_UR, STAND_LR);
    r.poseArm(1, STAND_UL, STAND_LL);
  } else {
    r.poseArm(-1, REST_UR, REST_LR);
    r.poseArm(1, REST_UL, REST_LL);
  }
}

function buildCurvedArrow(
  pts: THREE.Vector3[],
  mat: THREE.Material,
  disposables: Array<{ dispose: () => void }>,
  radius = 0.024,
  coneRadius = 0.064,
  coneHeight = 0.15,
): THREE.Group {
  const g = new THREE.Group();
  const curve = new THREE.CatmullRomCurve3(pts);
  const tubeGeo = new THREE.TubeGeometry(curve, 24, radius, 10, false);
  const coneGeo = new THREE.ConeGeometry(coneRadius, coneHeight, 14);
  disposables.push(tubeGeo, coneGeo);
  g.add(new THREE.Mesh(tubeGeo, mat));
  const endPt = curve.getPoint(1);
  const tan = curve.getTangent(1).normalize();
  const cone = new THREE.Mesh(coneGeo, mat);
  cone.position.copy(endPt);
  cone.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), tan);
  g.add(cone);
  g.visible = false;
  return g;
}

export const MASCOT_BODY_CHOREOGRAPHIES: Record<string, MascotBodyChoreographySpec> = {
  /* =========================================================================
     1-8: LIGHT RELAXATION (NECK / SHOULDER / UPPER BODY)
     ========================================================================= */
  neck_turn: {
    cycleSec: 4.4,
    defaultOrbit: { yaw: 0.16, pitch: 0.11, dist: 6.45, targetX: 0, targetY: 1.92, targetZ: 0.08 },
    buildGuides(r, disposables) {
      const makeArc = (dirSign: -1 | 1) => {
        const pts: THREE.Vector3[] = [];
        const rad = 1.05;
        for (let i = 0; i <= 16; i++) {
          const a = lerp(-0.34 * dirSign, 0.58 * dirSign, i / 16);
          pts.push(new THREE.Vector3(Math.sin(a) * rad, 2.22, Math.cos(a) * rad));
        }
        const g = buildCurvedArrow(pts, r.guideMat, disposables, 0.022, 0.06, 0.14);
        r.root.add(g);
        return g;
      };
      const arcR = makeArc(-1);
      const arcL = makeArc(1);
      return {
        update(t, visible) {
          const rightTurn = pulse(t, 0.05, 0.22, 0.34, 0.48);
          const leftTurn = pulse(t, 0.55, 0.72, 0.84, 0.97);
          arcR.visible = visible && rightTurn > 0.25;
          arcL.visible = visible && leftTurn > 0.25;
        },
      };
    },
    update(r, t) {
      setBaseBreath(r, t);
      const rightTurn = pulse(t, 0.05, 0.22, 0.34, 0.48);
      const leftTurn = pulse(t, 0.55, 0.72, 0.84, 0.97);
      const yaw = (rightTurn - leftTurn) * 0.64;
      r.rotateBoneWorld('Torso', 0, yaw * 0.16, 0);
      r.rotateBoneWorld('Neck', 0.02, yaw * 0.24, 0);
      r.rotateBoneWorld('Head', 0.02, yaw * 0.78, -yaw * 0.08);
      r.animateEars(t, leftTurn - rightTurn, Math.max(rightTurn, leftTurn));
    },
  },

  neck_tilt: {
    cycleSec: 4.8,
    defaultOrbit: { yaw: 0.14, pitch: 0.10, dist: 6.50, targetX: 0, targetY: 1.90, targetZ: 0.06 },
    update(r, t) {
      setBaseBreath(r, t);
      const tiltR = pulse(t, 0.05, 0.20, 0.36, 0.48);
      const tiltL = pulse(t, 0.55, 0.70, 0.86, 0.97);
      const zTilt = (tiltR - tiltL) * 0.46;
      r.rotateBoneWorld('Neck', 0.02, 0, zTilt * 0.30);
      r.rotateBoneWorld('Head', 0.02, 0, zTilt * 0.75);
      r.setShoulderOffset(1, 0, -tiltR * 0.09, 0);
      r.setShoulderOffset(-1, 0, -tiltL * 0.09, 0);
      r.animateEars(t, tiltR - tiltL, Math.max(tiltR, tiltL) * 1.45);
    },
  },

  neck_up: {
    cycleSec: 4.4,
    defaultOrbit: { yaw: 0.78, pitch: 0.09, dist: 6.65, targetX: 0, targetY: 1.90, targetZ: 0.08 },
    buildGuides(r, disposables) {
      const pts: THREE.Vector3[] = [];
      for (let i = 0; i <= 14; i++) {
        const a = lerp(0.02, 0.72, i / 14);
        pts.push(new THREE.Vector3(0, 2.25 + Math.sin(a) * 0.88, 0.22 + Math.cos(a) * 0.88));
      }
      const g = buildCurvedArrow(pts, r.guideMat, disposables, 0.022, 0.06, 0.14);
      r.root.add(g);
      return {
        update(t, visible) {
          const up = pulse(t, 0.10, 0.32, 0.68, 0.90);
          g.visible = visible && up > 0.25;
        },
      };
    },
    update(r, t) {
      setBaseBreath(r, t);
      const up = pulse(t, 0.10, 0.32, 0.68, 0.90);
      r.rotateBoneWorld('Torso', -0.07 * up, 0, 0);
      r.rotateBoneWorld('Neck', -0.14 * up, 0, 0);
      r.rotateBoneWorld('Head', -0.44 * up, 0, 0);
      r.animateEars(t, 0, up, 0.8);
    },
  },

  shoulder_shrug: {
    cycleSec: 3.6,
    defaultOrbit: { yaw: 0.18, pitch: 0.11, dist: 6.75, targetX: 0, targetY: 1.78, targetZ: 0.08 },
    update(r, t) {
      setBaseBreath(r, t);
      const up = pulse(t, 0.08, 0.28, 0.54, 0.76);
      r.setShoulderOffset(-1, up * 0.04, up * 0.22, 0);
      r.setShoulderOffset(1, -up * 0.04, up * 0.22, 0);
      r.rotateBoneWorld('Head', 0.04 * up, 0, 0);
      uR.set(-0.48, -0.84, 0.25).normalize();
      lR.set(-0.20, -0.80, 0.56).normalize();
      uL.set(0.48, -0.84, 0.25).normalize();
      lL.set(0.20, -0.80, 0.56).normalize();
      r.poseArm(-1, uR, lR);
      r.poseArm(1, uL, lL);
      r.animateEars(t, 0, up, 1.35);
    },
  },

  shoulder_roll: {
    cycleSec: 6.2,
    defaultOrbit: { yaw: 0.52, pitch: 0.12, dist: 6.80, targetX: 0, targetY: 1.78, targetZ: 0.08 },
    update(r, t) {
      setBaseBreath(r, t);
      const a = t < 0.5 ? (t / 0.5) * Math.PI * 2 : -((t - 0.5) / 0.5) * Math.PI * 2;
      const dy = Math.sin(a) * 0.16;
      const dz = Math.cos(a) * 0.16;
      r.setShoulderOffset(-1, 0, dy, dz);
      r.setShoulderOffset(1, 0, dy, dz);

      uR.set(-0.46 - Math.cos(a) * 0.10, -0.82 + Math.sin(a) * 0.12, 0.26 + Math.cos(a) * 0.22).normalize();
      lR.set(-0.22, -0.78 + Math.sin(a) * 0.14, 0.56 + Math.cos(a) * 0.12).normalize();
      uL.set(0.46 + Math.cos(a) * 0.10, -0.82 + Math.sin(a) * 0.12, 0.26 + Math.cos(a) * 0.22).normalize();
      lL.set(0.22, -0.78 + Math.sin(a) * 0.14, 0.56 + Math.cos(a) * 0.12).normalize();
      r.poseArm(-1, uR, lR);
      r.poseArm(1, uL, lL);
      r.animateEars(t, 0, 0.4, 1.15);
    },
  },

  chest_open: {
    cycleSec: 4.4,
    defaultOrbit: { yaw: 0.34, pitch: 0.12, dist: 7.05, targetX: 0, targetY: 1.76, targetZ: 0.06 },
    update(r, t) {
      setBaseBreath(r, t);
      const open = pulse(t, 0.08, 0.30, 0.66, 0.90);
      r.rotateBoneWorld('Torso', -0.10 * open, 0, 0);
      r.rotateBoneWorld('Head', -0.06 * open, 0, 0);
      r.setShoulderOffset(-1, 0, 0.04 * open, -0.10 * open);
      r.setShoulderOffset(1, 0, 0.04 * open, -0.10 * open);

      uR.set(-0.88, -0.04 + open * 0.14, lerp(0.46, -0.38, open)).normalize();
      lR.set(-0.18, 0.92, lerp(0.34, -0.32, open)).normalize();
      uL.set(0.88, -0.04 + open * 0.14, lerp(0.46, -0.38, open)).normalize();
      lL.set(0.18, 0.92, lerp(0.34, -0.32, open)).normalize();
      const reach = 1 + open * 0.12;
      r.poseArm(-1, uR, lR, reach, 1 + open * 0.08, lerp(1, 0.88, open));
      r.poseArm(1, uL, lL, reach, 1 + open * 0.08, lerp(1, 0.88, open));
      r.animateEars(t, 0, open, 1.0);
    },
  },

  overhead_stretch: {
    cycleSec: 4.6,
    defaultOrbit: { yaw: 0.20, pitch: 0.10, dist: 7.40, targetX: 0, targetY: 1.92, targetZ: 0.08 },
    update(r, t) {
      setBaseBreath(r, t);
      const reach = pulse(t, 0.06, 0.28, 0.68, 0.92);
      const topPulse = Math.sin(t * Math.PI * 4) * 0.03 * reach;
      r.setBodyOffset(0, reach * 0.08 + topPulse, 0);
      r.rotateBoneWorld('Torso', -0.06 * reach, 0, 0);
      r.setShoulderOffset(-1, 0, reach * 0.12, 0);
      r.setShoulderOffset(1, 0, reach * 0.12, 0);

      const ang = lerp(-1.12, 1.32, reach);
      uR.set(-Math.cos(ang), Math.sin(ang), lerp(0.24, 0.08, reach)).normalize();
      lR.set(lerp(-0.18, 0.08, reach), lerp(-0.72, 0.99, reach), lerp(0.56, 0.08, reach)).normalize();
      uL.set(Math.cos(ang), Math.sin(ang), lerp(0.24, 0.08, reach)).normalize();
      lL.set(lerp(0.18, -0.08, reach), lerp(-0.72, 0.99, reach), lerp(0.56, 0.08, reach)).normalize();
      r.poseArm(-1, uR, lR, 1 + reach * 0.18, 1 + reach * 0.12, lerp(1, 0.85, reach));
      r.poseArm(1, uL, lL, 1 + reach * 0.18, 1 + reach * 0.12, lerp(1, 0.85, reach));
      r.animateEars(t, 0, reach, 1.15);
    },
  },

  seated_side: {
    cycleSec: 5.8,
    defaultOrbit: { yaw: 0.16, pitch: 0.10, dist: 7.30, targetX: 0, targetY: 1.88, targetZ: 0.06 },
    update(r, t) {
      setBaseBreath(r, t);
      const pL = pulse(t, 0.05, 0.20, 0.36, 0.48);
      const pR = pulse(t, 0.55, 0.70, 0.86, 0.97);
      const bend = pR - pL;
      r.rotateBoneWorld('Abdomen', 0, 0, bend * 0.18);
      r.rotateBoneWorld('Torso', 0, 0, bend * 0.18);
      r.rotateBoneWorld('Head', 0, 0, bend * 0.14);

      if (pL >= pR) {
        const ang = lerp(-1.12, 1.30, pL);
        uR.set(-Math.cos(ang), Math.sin(ang), lerp(0.24, 0.10, pL)).normalize();
        lR.set(lerp(-0.18, 0.58, pL), lerp(-0.72, 0.81, pL), lerp(0.56, 0.10, pL)).normalize();
        uL.set(0.46, -0.85, 0.24).normalize();
        lL.set(0.18, -0.82, 0.54).normalize();
        r.poseArm(-1, uR, lR, 1 + pL * 0.20, 1 + pL * 0.14, lerp(1, 0.82, pL));
        r.poseArm(1, uL, lL);
      } else {
        const ang = lerp(-1.12, 1.30, pR);
        uL.set(Math.cos(ang), Math.sin(ang), lerp(0.24, 0.10, pR)).normalize();
        lL.set(lerp(0.18, -0.58, pR), lerp(-0.72, 0.81, pR), lerp(0.56, 0.10, pR)).normalize();
        uR.set(-0.46, -0.85, 0.24).normalize();
        lR.set(-0.18, -0.82, 0.54).normalize();
        r.poseArm(-1, uR, lR);
        r.poseArm(1, uL, lL, 1 + pR * 0.20, 1 + pR * 0.14, lerp(1, 0.82, pR));
      }
      r.animateEars(t, bend, Math.max(pL, pR) * 1.35);
    },
  },

  /* =========================================================================
     9-14: SEATED UPPER-BODY & SHOULDER-BACK STRETCHES (Approved Hero Style!)
     ========================================================================= */
  arm_cross_stretch: {
    cycleSec: 6.4,
    defaultOrbit: { yaw: 0.22, pitch: 0.12, dist: 6.85, targetX: 0, targetY: 1.76, targetZ: 0.08 },
    buildGuides(r, disposables) {
      const makeArc = (dirSign: -1 | 1) => {
        const g = buildCurvedArrow(
          [
            new THREE.Vector3(-0.42 * dirSign, 0.96, 1.18),
            new THREE.Vector3(0.02 * dirSign, 0.92, 1.24),
            new THREE.Vector3(0.46 * dirSign, 0.96, 1.14),
          ],
          r.guideMat,
          disposables,
          0.022,
          0.062,
          0.15,
        );
        r.root.add(g);
        return g;
      };
      const gR = makeArc(1);
      const gL = makeArc(-1);
      return {
        update(t, visible) {
          const pR = pulse(t, 0.04, 0.17, 0.37, 0.47);
          const pL = pulse(t, 0.54, 0.67, 0.87, 0.97);
          gR.visible = visible && pR > 0.58;
          gL.visible = visible && pL > 0.58;
        },
      };
    },
    update(r, t) {
      setBaseBreath(r, t);
      const pR = pulse(t, 0.04, 0.17, 0.37, 0.47);
      const pL = pulse(t, 0.54, 0.67, 0.87, 0.97);
      const deepR = pulse(t, 0.19, 0.27, 0.31, 0.37);
      const deepL = pulse(t, 0.69, 0.77, 0.81, 0.87);

      const activeBias = pR - pL;
      const activeIntensity = Math.max(pR, pL);
      r.rotateBoneWorld('Torso', 0.02 * activeIntensity, activeBias * 0.18 + (deepR - deepL) * 0.06, 0);
      r.rotateBoneWorld('Head', 0.03 * activeIntensity, -activeBias * 0.28, -activeBias * 0.07);

      const sUR = new THREE.Vector3(0.56, -0.34, 0.75).normalize();
      const sLR = new THREE.Vector3(0.98, -0.04, 0.19).normalize();
      const hUL = new THREE.Vector3(-0.36, -0.68, 0.64).normalize();
      const hLL = new THREE.Vector3(-0.24, 0.66, 0.71).normalize();

      const sUL = new THREE.Vector3(-0.56, -0.34, 0.75).normalize();
      const sLL = new THREE.Vector3(-0.98, -0.04, 0.19).normalize();
      const hUR = new THREE.Vector3(0.36, -0.68, 0.64).normalize();
      const hLR = new THREE.Vector3(0.24, 0.66, 0.71).normalize();

      if (pR >= pL) {
        r.setShoulderOffset(-1, 0, -pR * 0.02, pR * 0.22);
        r.setShoulderOffset(1, 0, -pR * 0.04, pR * 0.20);
        uR.lerpVectors(REST_UR, sUR, pR);
        uR.x += deepR * 0.08;
        uR.normalize();
        lR.lerpVectors(REST_LR, sLR, pR).normalize();
        uL.lerpVectors(REST_UL, hUL, pR).normalize();
        lL.lerpVectors(REST_LL, hLL, pR);
        lL.z -= deepR * 0.10;
        lL.normalize();
        r.poseArm(-1, uR, lR, 1 + pR * 0.20 + deepR * 0.05, 1 + pR * 0.16, lerp(1, 0.80, pR));
        r.poseArm(1, uL, lL, 1, 1, lerp(1, 0.78, pR));
      } else {
        r.setShoulderOffset(1, 0, -pL * 0.02, pL * 0.22);
        r.setShoulderOffset(-1, 0, -pL * 0.04, pL * 0.20);
        uL.lerpVectors(REST_UL, sUL, pL);
        uL.x -= deepL * 0.08;
        uL.normalize();
        lL.lerpVectors(REST_LL, sLL, pL).normalize();
        uR.lerpVectors(REST_UR, hUR, pL).normalize();
        lR.lerpVectors(REST_LR, hLR, pL);
        lR.z -= deepL * 0.10;
        lR.normalize();
        r.poseArm(1, uL, lL, 1 + pL * 0.20 + deepL * 0.05, 1 + pL * 0.16, lerp(1, 0.80, pL));
        r.poseArm(-1, uR, lR, 1, 1, lerp(1, 0.78, pL));
      }
      r.animateEars(t, activeBias, activeIntensity);
    },
  },

  triceps_stretch: {
    cycleSec: 6.2,
    defaultOrbit: { yaw: 0.28, pitch: 0.12, dist: 7.35, targetX: 0, targetY: 1.94, targetZ: 0.06 },
    update(r, t) {
      setBaseBreath(r, t);
      const pR = pulse(t, 0.05, 0.20, 0.36, 0.47);
      const pL = pulse(t, 0.55, 0.70, 0.86, 0.97);
      const deepR = pulse(t, 0.22, 0.28, 0.32, 0.37);
      const deepL = pulse(t, 0.72, 0.78, 0.82, 0.87);

      r.rotateBoneWorld('Head', 0.04 * (pR + pL), (pR - pL) * 0.08, 0);
      r.rotateBoneWorld('Torso', 0, 0, (pR - pL) * 0.06);

      if (pR >= pL) {
        const angR = lerp(-1.12, 1.38, pR);
        uR.set(-Math.cos(angR) * 0.72, Math.sin(angR), lerp(0.24, -0.06, pR)).normalize();
        lR.set(lerp(-0.18, 0.48, pR), lerp(-0.74, -0.78, pR), lerp(0.56, -0.40, pR)).normalize();
        const angL = lerp(-1.12, 1.24, pR);
        uL.set(Math.cos(angL) * 0.82, Math.sin(angL), lerp(0.24, 0.14, pR)).normalize();
        lL.set(lerp(0.18, -0.94, pR), lerp(-0.74, 0.30 - deepR * 0.10, pR), lerp(0.56, 0.06, pR)).normalize();
        r.poseArm(-1, uR, lR, 1 + pR * 0.22, 1 + pR * 0.14, lerp(1, 0.82, pR));
        r.poseArm(1, uL, lL, 1 + pR * 0.24, 1 + pR * 0.18, lerp(1, 0.80, pR));
      } else {
        const angL = lerp(-1.12, 1.38, pL);
        uL.set(Math.cos(angL) * 0.72, Math.sin(angL), lerp(0.24, -0.06, pL)).normalize();
        lL.set(lerp(0.18, -0.48, pL), lerp(-0.74, -0.78, pL), lerp(0.56, -0.40, pL)).normalize();
        const angR = lerp(-1.12, 1.24, pL);
        uR.set(-Math.cos(angR) * 0.82, Math.sin(angR), lerp(0.24, 0.14, pL)).normalize();
        lR.set(lerp(-0.18, 0.94, pL), lerp(-0.74, 0.30 - deepL * 0.10, pL), lerp(0.56, 0.06, pL)).normalize();
        r.poseArm(1, uL, lL, 1 + pL * 0.22, 1 + pL * 0.14, lerp(1, 0.82, pL));
        r.poseArm(-1, uR, lR, 1 + pL * 0.24, 1 + pL * 0.18, lerp(1, 0.80, pL));
      }
      r.animateEars(t, pR - pL, Math.max(pR, pL));
    },
  },

  forearm_stretch: {
    cycleSec: 6.2,
    defaultOrbit: { yaw: 0.62, pitch: 0.14, dist: 6.95, targetX: 0, targetY: 1.72, targetZ: 0.22 },
    update(r, t) {
      setBaseBreath(r, t);
      const pR = pulse(t, 0.05, 0.19, 0.37, 0.48);
      const pL = pulse(t, 0.55, 0.69, 0.87, 0.97);
      const flexSwitch =
        smoothstep(0.26, 0.33, t) * (1 - smoothstep(0.45, 0.50, t)) + smoothstep(0.76, 0.83, t);

      if (pR >= pL) {
        r.setShoulderOffset(-1, 0, -0.04 * pR, 0.20 * pR);
        r.setShoulderOffset(1, 0, -0.04 * pR, 0.16 * pR);
        uR.lerpVectors(REST_UR, new THREE.Vector3(0.18, -0.18, 0.97).normalize(), pR).normalize();
        lR.lerpVectors(REST_LR, new THREE.Vector3(0.12, lerp(0.06, -0.08, flexSwitch), 0.99).normalize(), pR).normalize();
        uL.lerpVectors(REST_UL, new THREE.Vector3(-0.28, -0.26, 0.92).normalize(), pR).normalize();
        lL.lerpVectors(REST_LL, new THREE.Vector3(-0.62, lerp(0.20, -0.12, flexSwitch), 0.76).normalize(), pR).normalize();
        r.poseArm(-1, uR, lR, 1 + pR * 0.22, 1 + pR * 0.16, lerp(1, 0.80, pR));
        r.poseArm(1, uL, lL, 1 + pR * 0.16, 1 + pR * 0.14, lerp(1, 0.78, pR));
      } else {
        r.setShoulderOffset(1, 0, -0.04 * pL, 0.20 * pL);
        r.setShoulderOffset(-1, 0, -0.04 * pL, 0.16 * pL);
        uL.lerpVectors(REST_UL, new THREE.Vector3(-0.18, -0.18, 0.97).normalize(), pL).normalize();
        lL.lerpVectors(REST_LL, new THREE.Vector3(-0.12, lerp(0.06, -0.08, flexSwitch), 0.99).normalize(), pL).normalize();
        uR.lerpVectors(REST_UR, new THREE.Vector3(0.28, -0.26, 0.92).normalize(), pL).normalize();
        lR.lerpVectors(REST_LR, new THREE.Vector3(0.62, lerp(0.20, -0.12, flexSwitch), 0.76).normalize(), pL).normalize();
        r.poseArm(1, uL, lL, 1 + pL * 0.22, 1 + pL * 0.16, lerp(1, 0.80, pL));
        r.poseArm(-1, uR, lR, 1 + pL * 0.16, 1 + pL * 0.14, lerp(1, 0.78, pL));
      }
      r.animateEars(t, pR - pL, Math.max(pR, pL) * 0.7);
    },
  },

  upper_back_stretch: {
    cycleSec: 4.8,
    defaultOrbit: { yaw: 0.66, pitch: 0.12, dist: 7.05, targetX: 0, targetY: 1.76, targetZ: 0.16 },
    update(r, t) {
      setBaseBreath(r, t);
      const push = pulse(t, 0.08, 0.30, 0.70, 0.92);
      r.rotateBoneWorld('Abdomen', 0.10 * push, 0, 0);
      r.rotateBoneWorld('Torso', 0.14 * push, 0, 0);
      r.rotateBoneWorld('Head', 0.18 * push, 0, 0);
      r.setShoulderOffset(-1, 0, -0.02 * push, 0.22 * push);
      r.setShoulderOffset(1, 0, -0.02 * push, 0.22 * push);

      uR.lerpVectors(REST_UR, new THREE.Vector3(0.22, -0.06, 0.97).normalize(), push).normalize();
      lR.lerpVectors(REST_LR, new THREE.Vector3(0.38, -0.04, 0.92).normalize(), push).normalize();
      uL.lerpVectors(REST_UL, new THREE.Vector3(-0.22, -0.06, 0.97).normalize(), push).normalize();
      lL.lerpVectors(REST_LL, new THREE.Vector3(-0.38, -0.04, 0.92).normalize(), push).normalize();
      r.poseArm(-1, uR, lR, 1 + push * 0.22, 1 + push * 0.16, lerp(1, 0.80, push));
      r.poseArm(1, uL, lL, 1 + push * 0.22, 1 + push * 0.16, lerp(1, 0.80, push));
      r.animateEars(t, 0, push, 0.9);
    },
  },

  anterior_shoulder_stretch: {
    cycleSec: 4.8,
    defaultOrbit: { yaw: 2.38, pitch: 0.14, dist: 7.05, targetX: 0, targetY: 1.76, targetZ: -0.08 },
    update(r, t) {
      setBaseBreath(r, t);
      const open = pulse(t, 0.08, 0.30, 0.70, 0.92);
      r.rotateBoneWorld('Torso', -0.14 * open, 0, 0);
      r.rotateBoneWorld('Head', -0.08 * open, 0, 0);
      r.setShoulderOffset(-1, 0, 0, -0.16 * open);
      r.setShoulderOffset(1, 0, 0, -0.16 * open);

      uR.lerpVectors(REST_UR, new THREE.Vector3(-0.24, -0.68, -0.69).normalize(), open).normalize();
      lR.lerpVectors(REST_LR, new THREE.Vector3(0.56, -0.54, -0.63).normalize(), open).normalize();
      uL.lerpVectors(REST_UL, new THREE.Vector3(0.24, -0.68, -0.69).normalize(), open).normalize();
      lL.lerpVectors(REST_LL, new THREE.Vector3(-0.56, -0.54, -0.63).normalize(), open).normalize();
      r.poseArm(-1, uR, lR, 1 + open * 0.16, 1 + open * 0.12, lerp(1, 0.82, open));
      r.poseArm(1, uL, lL, 1 + open * 0.16, 1 + open * 0.12, lerp(1, 0.82, open));
      r.animateEars(t, 0, open, 0.9);
    },
  },

  shoulder_touch_twist: {
    cycleSec: 6.8,
    defaultOrbit: { yaw: 0.32, pitch: 0.12, dist: 7.25, targetX: 0, targetY: 1.86, targetZ: 0.06 },
    update(r, t) {
      setBaseBreath(r, t);
      const hold1 = pulse(t, 0.04, 0.16, 0.40, 0.49);
      const twist1 = pulse(t, 0.18, 0.27, 0.36, 0.43);
      const hold2 = pulse(t, 0.53, 0.65, 0.89, 0.98);
      const twist2 = pulse(t, 0.67, 0.76, 0.85, 0.92);

      if (hold1 >= hold2) {
        r.rotateBoneWorld('Abdomen', 0.06 * twist1, -0.24 * twist1, -0.18 * twist1);
        r.rotateBoneWorld('Torso', 0.06 * twist1, -0.26 * twist1, -0.16 * twist1);
        r.rotateBoneWorld('Head', 0.04 * twist1, -0.16 * twist1, -0.10 * twist1);

        const angR = lerp(-1.12, 1.24, hold1);
        uR.set(-Math.cos(angR) * 0.82, Math.sin(angR), lerp(0.24, -0.06, hold1)).normalize();
        lR.set(lerp(-0.18, 0.62, hold1), lerp(-0.74, -0.66, hold1), lerp(0.56, -0.42, hold1)).normalize();
        uL.lerpVectors(REST_UL, new THREE.Vector3(-0.48, -0.40, 0.78).normalize(), hold1).normalize();
        lL.lerpVectors(REST_LL, new THREE.Vector3(-0.78, 0.52, -0.34).normalize(), hold1).normalize();
        r.poseArm(-1, uR, lR, 1 + hold1 * 0.20, 1 + hold1 * 0.14, lerp(1, 0.80, hold1));
        r.poseArm(1, uL, lL, 1 + hold1 * 0.14, 1 + hold1 * 0.12, lerp(1, 0.80, hold1));
        r.animateEars(t, -1, twist1 * 1.4);
      } else {
        r.rotateBoneWorld('Abdomen', 0.06 * twist2, 0.24 * twist2, 0.18 * twist2);
        r.rotateBoneWorld('Torso', 0.06 * twist2, 0.26 * twist2, 0.16 * twist2);
        r.rotateBoneWorld('Head', 0.04 * twist2, 0.16 * twist2, 0.10 * twist2);

        const angL = lerp(-1.12, 1.24, hold2);
        uL.set(Math.cos(angL) * 0.82, Math.sin(angL), lerp(0.24, -0.06, hold2)).normalize();
        lL.set(lerp(0.18, -0.62, hold2), lerp(-0.74, -0.66, hold2), lerp(0.56, -0.42, hold2)).normalize();
        uR.lerpVectors(REST_UR, new THREE.Vector3(0.48, -0.40, 0.78).normalize(), hold2).normalize();
        lR.lerpVectors(REST_LR, new THREE.Vector3(0.78, 0.52, -0.34).normalize(), hold2).normalize();
        r.poseArm(1, uL, lL, 1 + hold2 * 0.20, 1 + hold2 * 0.14, lerp(1, 0.80, hold2));
        r.poseArm(-1, uR, lR, 1 + hold2 * 0.14, 1 + hold2 * 0.12, lerp(1, 0.80, hold2));
        r.animateEars(t, 1, twist2 * 1.4);
      }
    },
  },

  /* =========================================================================
     15-24: STANDING ACTIVE WORKOUT EXERCISES (ALL 10 Including Calf Raise!)
     ========================================================================= */
  squat: {
    cycleSec: 3.4,
    defaultOrbit: { yaw: 0.56, pitch: 0.12, dist: 7.05, targetX: 0, targetY: 1.66, targetZ: 0.10 },
    update(r, t) {
      setBaseBreath(r, t, true);
      const down = pulse(t, 0.08, 0.40, 0.56, 0.90);
      r.setBodyOffset(0, -down * 0.34, -down * 0.20);
      r.rotateBoneWorld('Abdomen', 0.18 * down, 0, 0);
      r.rotateBoneWorld('Torso', 0.12 * down, 0, 0);
      r.rotateBoneWorld('Head', -0.22 * down, 0, 0);

      // Feet stay planted slightly wide while knees track smoothly forward
      r.setFootOffset(-1, -0.08 * down, 0, 0.06 * down);
      r.setFootOffset(1, 0.08 * down, 0, 0.06 * down);
      tR.lerpVectors(LEG_DOWN_R, new THREE.Vector3(-0.18, -0.24, 0.95).normalize(), down).normalize();
      sR.lerpVectors(LEG_DOWN_R, new THREE.Vector3(-0.08, -0.84, -0.53).normalize(), down).normalize();
      tL.lerpVectors(LEG_DOWN_L, new THREE.Vector3(0.18, -0.24, 0.95).normalize(), down).normalize();
      sL.lerpVectors(LEG_DOWN_L, new THREE.Vector3(0.08, -0.84, -0.53).normalize(), down).normalize();
      r.poseLeg(-1, tR, sR);
      r.poseLeg(1, tL, sL);

      // Counterbalance arms reach cleanly straight forward
      uR.lerpVectors(STAND_UR, new THREE.Vector3(-0.14, -0.10, 0.98).normalize(), down).normalize();
      lR.lerpVectors(STAND_LR, new THREE.Vector3(0.02, -0.06, 0.99).normalize(), down).normalize();
      uL.lerpVectors(STAND_UL, new THREE.Vector3(0.14, -0.10, 0.98).normalize(), down).normalize();
      lL.lerpVectors(STAND_LL, new THREE.Vector3(-0.02, -0.06, 0.99).normalize(), down).normalize();
      r.poseArm(-1, uR, lR, 1 + down * 0.16, 1 + down * 0.10, lerp(1, 0.86, down));
      r.poseArm(1, uL, lL, 1 + down * 0.16, 1 + down * 0.10, lerp(1, 0.86, down));
      r.animateEars(t, 0, down, 1.55);
    },
  },

  jumping_jack: {
    cycleSec: 2.2,
    defaultOrbit: { yaw: 0.14, pitch: 0.10, dist: 7.50, targetX: 0, targetY: 1.88, targetZ: 0.06 },
    update(r, t) {
      setBaseBreath(r, t, true);
      const open = pulse(t, 0.06, 0.38, 0.54, 0.88);
      const hop = Math.sin(Math.min(1, open * 2) * Math.PI) * 0.24;
      r.setBodyOffset(0, hop - open * 0.06, 0);

      // Wide jumping-jack stance on open
      r.setFootOffset(-1, -open * 0.36, hop * 0.72, 0);
      r.setFootOffset(1, open * 0.36, hop * 0.72, 0);
      tR.set(-0.10 - open * 0.42, -Math.cos(open * 0.46), 0.12).normalize();
      sR.set(-0.08 - open * 0.38, -Math.cos(open * 0.42), 0.08).normalize();
      tL.set(0.10 + open * 0.42, -Math.cos(open * 0.46), 0.12).normalize();
      sL.set(0.08 + open * 0.38, -Math.cos(open * 0.42), 0.08).normalize();
      r.poseLeg(-1, tR, sR);
      r.poseLeg(1, tL, sL);

      const armAng = lerp(-1.18, 1.24, open);
      uR.set(-Math.cos(armAng), Math.sin(armAng), 0.12).normalize();
      lR.set(-Math.cos(armAng + 0.12 * open), Math.sin(armAng + 0.12 * open), 0.14).normalize();
      uL.set(Math.cos(armAng), Math.sin(armAng), 0.12).normalize();
      lL.set(Math.cos(armAng + 0.12 * open), Math.sin(armAng + 0.12 * open), 0.14).normalize();
      r.poseArm(-1, uR, lR, 1 + open * 0.14, 1 + open * 0.10, lerp(1, 0.86, open));
      r.poseArm(1, uL, lL, 1 + open * 0.14, 1 + open * 0.10, lerp(1, 0.86, open));
      r.animateEars(t, 0, open, 2.2);
    },
  },

  high_knees: {
    cycleSec: 2.0,
    defaultOrbit: { yaw: 0.52, pitch: 0.10, dist: 7.15, targetX: 0, targetY: 1.78, targetZ: 0.08 },
    update(r, t) {
      setBaseBreath(r, t, true);
      const liftR = pulse(t, 0.02, 0.22, 0.30, 0.48);
      const liftL = pulse(t, 0.52, 0.72, 0.80, 0.98);
      const bounce = (liftR + liftL) * 0.14;
      r.setBodyOffset(0, bounce, 0);
      r.rotateBoneWorld('Torso', 0.04, (liftL - liftR) * 0.18, (liftR - liftL) * 0.06);

      // Drive lifted knee & foot high in front
      r.setFootOffset(-1, 0, liftR * 0.42, liftR * 0.30, liftR * 0.35);
      r.setFootOffset(1, 0, liftL * 0.42, liftL * 0.30, liftL * 0.35);
      tR.lerpVectors(LEG_DOWN_R, new THREE.Vector3(-0.08, 0.24, 0.96).normalize(), liftR).normalize();
      sR.lerpVectors(LEG_DOWN_R, new THREE.Vector3(-0.06, -0.94, -0.32).normalize(), liftR).normalize();
      tL.lerpVectors(LEG_DOWN_L, new THREE.Vector3(0.08, 0.24, 0.96).normalize(), liftL).normalize();
      sL.lerpVectors(LEG_DOWN_L, new THREE.Vector3(0.06, -0.94, -0.32).normalize(), liftL).normalize();
      r.poseLeg(-1, tR, sR);
      r.poseLeg(1, tL, sL);

      const swingR = liftL - liftR;
      const swingL = liftR - liftL;
      uR.set(-0.32, -0.74 + swingR * 0.22, 0.18 + swingR * 0.62).normalize();
      lR.set(-0.08, -0.14 + swingR * 0.62, 0.86 + swingR * 0.12).normalize();
      uL.set(0.32, -0.74 + swingL * 0.22, 0.18 + swingL * 0.62).normalize();
      lL.set(0.08, -0.14 + swingL * 0.62, 0.86 + swingL * 0.12).normalize();
      r.poseArm(-1, uR, lR);
      r.poseArm(1, uL, lL);
      r.animateEars(t, liftR - liftL, Math.max(liftR, liftL), 2.0);
    },
  },

  arm_windmill: {
    cycleSec: 2.8,
    defaultOrbit: { yaw: 0.46, pitch: 0.10, dist: 7.45, targetX: 0, targetY: 1.84, targetZ: 0.06 },
    update(r, t) {
      setBaseBreath(r, t, true);
      const aR = t * Math.PI * 2;
      const aL = aR + Math.PI;
      r.rotateBoneWorld('Torso', 0, Math.sin(aR) * 0.22, 0);
      r.rotateBoneWorld('Head', 0, -Math.sin(aR) * 0.14, 0);

      uR.set(-0.34, Math.sin(aR), Math.cos(aR)).normalize();
      lR.set(-0.28, Math.sin(aR + 0.08), Math.cos(aR + 0.08)).normalize();
      uL.set(0.34, Math.sin(aL), Math.cos(aL)).normalize();
      lL.set(0.28, Math.sin(aL + 0.08), Math.cos(aL + 0.08)).normalize();
      r.poseArm(-1, uR, lR, 1.15, 1.10, 0.86);
      r.poseArm(1, uL, lL, 1.15, 1.10, 0.86);
      r.animateEars(t, Math.sin(aR), 0.7, 1.45);
    },
  },

  standing_lunge: {
    cycleSec: 4.6,
    defaultOrbit: { yaw: 0.86, pitch: 0.10, dist: 7.35, targetX: 0, targetY: 1.68, targetZ: 0.06 },
    update(r, t) {
      setBaseBreath(r, t, true);
      const lungeR = pulse(t, 0.04, 0.20, 0.34, 0.48);
      const lungeL = pulse(t, 0.54, 0.70, 0.84, 0.98);
      const depth = Math.max(lungeR, lungeL);

      r.setBodyOffset(0, -depth * 0.28, 0);
      r.rotateBoneWorld('Torso', 0.08 * depth, 0, 0);

      // Hands balanced neatly near waist
      uR.set(-0.62, -0.74, 0.14).normalize();
      lR.set(0.52, -0.76, 0.38).normalize();
      uL.set(0.62, -0.74, 0.14).normalize();
      lL.set(-0.52, -0.76, 0.38).normalize();
      r.poseArm(-1, uR, lR);
      r.poseArm(1, uL, lL);

      if (lungeR >= lungeL) {
        r.setFootOffset(-1, 0, 0, lungeR * 0.46);
        r.setFootOffset(1, 0, lungeR * 0.05, -lungeR * 0.42, lungeR * 0.38);
        tR.lerpVectors(LEG_DOWN_R, new THREE.Vector3(-0.08, -0.26, 0.96).normalize(), lungeR).normalize();
        sR.lerpVectors(LEG_DOWN_R, new THREE.Vector3(-0.06, -0.96, -0.26).normalize(), lungeR).normalize();
        tL.lerpVectors(LEG_DOWN_L, new THREE.Vector3(0.06, -0.76, -0.64).normalize(), lungeR).normalize();
        sL.lerpVectors(LEG_DOWN_L, new THREE.Vector3(0.06, -0.36, -0.93).normalize(), lungeR).normalize();
      } else {
        r.setFootOffset(1, 0, 0, lungeL * 0.46);
        r.setFootOffset(-1, 0, lungeL * 0.05, -lungeL * 0.42, lungeL * 0.38);
        tL.lerpVectors(LEG_DOWN_L, new THREE.Vector3(0.08, -0.26, 0.96).normalize(), lungeL).normalize();
        sL.lerpVectors(LEG_DOWN_L, new THREE.Vector3(0.06, -0.96, -0.26).normalize(), lungeL).normalize();
        tR.lerpVectors(LEG_DOWN_R, new THREE.Vector3(-0.06, -0.76, -0.64).normalize(), lungeL).normalize();
        sR.lerpVectors(LEG_DOWN_R, new THREE.Vector3(-0.06, -0.36, -0.93).normalize(), lungeL).normalize();
      }
      r.poseLeg(-1, tR, sR);
      r.poseLeg(1, tL, sL);
      r.animateEars(t, 0, depth, 1.35);
    },
  },

  standing_side: {
    cycleSec: 5.8,
    defaultOrbit: { yaw: 0.14, pitch: 0.10, dist: 7.45, targetX: 0, targetY: 1.88, targetZ: 0.06 },
    update(r, t) {
      setBaseBreath(r, t, true);
      const pL = pulse(t, 0.05, 0.20, 0.36, 0.48);
      const pR = pulse(t, 0.55, 0.70, 0.86, 0.97);
      const bend = pR - pL;
      r.setFootOffset(-1, -0.14, 0, 0);
      r.setFootOffset(1, 0.14, 0, 0);
      r.rotateBoneWorld('Abdomen', 0, 0, bend * 0.22);
      r.rotateBoneWorld('Torso', 0, 0, bend * 0.22);
      r.rotateBoneWorld('Head', 0, 0, bend * 0.14);

      if (pL >= pR) {
        const ang = lerp(-1.14, 1.32, pL);
        uR.set(-Math.cos(ang), Math.sin(ang), 0.10).normalize();
        lR.set(lerp(-0.18, 0.62, pL), lerp(-0.88, 0.78, pL), 0.10).normalize();
        uL.set(0.36, -0.92, 0.14).normalize();
        lL.set(0.16, -0.96, 0.20).normalize();
        r.poseArm(-1, uR, lR, 1 + pL * 0.22, 1 + pL * 0.14, lerp(1, 0.82, pL));
        r.poseArm(1, uL, lL);
      } else {
        const ang = lerp(-1.14, 1.32, pR);
        uL.set(Math.cos(ang), Math.sin(ang), 0.10).normalize();
        lL.set(lerp(0.18, -0.62, pR), lerp(-0.88, 0.78, pR), 0.10).normalize();
        uR.set(-0.36, -0.92, 0.14).normalize();
        lR.set(-0.16, -0.96, 0.20).normalize();
        r.poseArm(-1, uR, lR);
        r.poseArm(1, uL, lL, 1 + pR * 0.22, 1 + pR * 0.14, lerp(1, 0.82, pR));
      }
      r.animateEars(t, bend, Math.max(pL, pR) * 1.45);
    },
  },

  torso_twist: {
    cycleSec: 3.8,
    defaultOrbit: { yaw: 0.16, pitch: 0.11, dist: 7.05, targetX: 0, targetY: 1.78, targetZ: 0.08 },
    update(r, t) {
      setBaseBreath(r, t, true);
      const yaw = Math.sin(t * Math.PI * 2) * 0.68;
      r.setFootOffset(-1, -0.10, 0, 0);
      r.setFootOffset(1, 0.10, 0, 0);
      r.rotateBoneWorld('Abdomen', 0, yaw * 0.36, 0);
      r.rotateBoneWorld('Torso', 0, yaw * 0.64, 0);
      r.rotateBoneWorld('Head', 0, yaw * 0.18, 0);

      // Elbows wide & forearms folded neatly across mid-chest below chin
      uR.set(-0.76, -0.34, 0.56).normalize();
      lR.set(0.92, -0.02, 0.38).normalize();
      uL.set(0.76, -0.34, 0.56).normalize();
      lL.set(-0.92, 0.02, 0.38).normalize();
      r.poseArm(-1, uR, lR, 1.06, 1.04, 0.84);
      r.poseArm(1, uL, lL, 1.06, 1.04, 0.84);
      r.animateEars(t, Math.sign(yaw), Math.abs(yaw) * 1.25);
    },
  },

  calf_raise: {
    cycleSec: 2.8,
    defaultOrbit: { yaw: 0.64, pitch: 0.12, dist: 7.45, targetX: 0, targetY: 1.72, targetZ: 0.06 },
    buildGuides(r, disposables) {
      const g = new THREE.Group();
      const stemGeo = new THREE.CapsuleGeometry(0.024, 0.36, 8, 12);
      const coneGeo = new THREE.ConeGeometry(0.068, 0.16, 14);
      disposables.push(stemGeo, coneGeo);

      const makeLiftArrow = (x: number) => {
        const sub = new THREE.Group();
        const stem = new THREE.Mesh(stemGeo, r.guideMat);
        stem.position.set(x, 0.36, 0.02);
        const cone = new THREE.Mesh(coneGeo, r.guideMat);
        cone.position.set(x, 0.62, 0.02);
        sub.add(stem, cone);
        return sub;
      };
      g.add(makeLiftArrow(-0.82), makeLiftArrow(0.82));
      g.visible = false;
      r.root.add(g);
      return {
        update(t, visible) {
          const raise = pulse(t, 0.08, 0.36, 0.62, 0.88);
          g.visible = visible && raise > 0.12;
          g.position.y = raise * 0.30;
        },
      };
    },
    update(r, t) {
      setBaseBreath(r, t, true);
      const raise = pulse(t, 0.08, 0.36, 0.62, 0.88);
      // Rise crisply up onto toe-tips (Body lifts + both feet pitch forward onto tiptoes!)
      r.setBodyOffset(0, raise * 0.42, raise * 0.06);
      r.setFootOffset(-1, 0, raise * 0.14, 0, raise * 0.62);
      r.setFootOffset(1, 0, raise * 0.14, 0, raise * 0.62);

      // Hands balanced gracefully at sides/hips
      uR.set(-0.56, -0.78, 0.14).normalize();
      lR.set(0.36, -0.82, 0.44).normalize();
      uL.set(0.56, -0.78, 0.14).normalize();
      lL.set(-0.36, -0.82, 0.44).normalize();
      r.poseArm(-1, uR, lR);
      r.poseArm(1, uL, lL);
      r.animateEars(t, 0, raise, 1.55);
    },
  },

  w_back_pull: {
    cycleSec: 3.4,
    defaultOrbit: { yaw: 0.22, pitch: 0.10, dist: 7.40, targetX: 0, targetY: 1.88, targetZ: 0.06 },
    update(r, t) {
      setBaseBreath(r, t, true);
      const pull = pulse(t, 0.12, 0.42, 0.62, 0.90);
      r.rotateBoneWorld('Torso', -0.09 * pull, 0, 0);
      r.setShoulderOffset(-1, 0, lerp(0.10, -0.06, pull), -0.10 * pull);
      r.setShoulderOffset(1, 0, lerp(0.10, -0.06, pull), -0.10 * pull);

      uR.lerpVectors(
        new THREE.Vector3(-0.48, 0.87, 0.10).normalize(),
        new THREE.Vector3(-0.78, -0.52, -0.34).normalize(),
        pull,
      ).normalize();
      lR.lerpVectors(
        new THREE.Vector3(-0.34, 0.93, 0.10).normalize(),
        new THREE.Vector3(-0.26, 0.93, -0.24).normalize(),
        pull,
      ).normalize();

      uL.lerpVectors(
        new THREE.Vector3(0.48, 0.87, 0.10).normalize(),
        new THREE.Vector3(0.78, -0.52, -0.34).normalize(),
        pull,
      ).normalize();
      lL.lerpVectors(
        new THREE.Vector3(0.34, 0.93, 0.10).normalize(),
        new THREE.Vector3(0.26, 0.93, -0.24).normalize(),
        pull,
      ).normalize();
      r.poseArm(-1, uR, lR, 1.14, 1.08, 0.86);
      r.poseArm(1, uL, lL, 1.14, 1.08, 0.86);
      r.animateEars(t, 0, pull, 1.15);
    },
  },

  cross_knee: {
    cycleSec: 3.0,
    defaultOrbit: { yaw: 0.24, pitch: 0.10, dist: 7.35, targetX: 0, targetY: 1.82, targetZ: 0.08 },
    update(r, t) {
      setBaseBreath(r, t, true);
      const c1 = pulse(t, 0.04, 0.22, 0.30, 0.46);
      const c2 = pulse(t, 0.54, 0.72, 0.80, 0.96);

      const guardUR = new THREE.Vector3(-0.84, 0.36, 0.38).normalize();
      const guardLR = new THREE.Vector3(0.48, 0.82, 0.30).normalize();
      const guardUL = new THREE.Vector3(0.84, 0.36, 0.38).normalize();
      const guardLL = new THREE.Vector3(-0.48, 0.82, 0.30).normalize();

      r.rotateBoneWorld('Abdomen', 0.12 * (c1 + c2), (c1 - c2) * 0.24, (c2 - c1) * 0.12);
      r.rotateBoneWorld('Torso', 0.14 * (c1 + c2), (c1 - c2) * 0.28, (c2 - c1) * 0.10);
      r.rotateBoneWorld('Head', -0.08 * (c1 + c2), (c2 - c1) * 0.16, 0);

      // Lifted opposite knee + foot
      r.setFootOffset(1, -c1 * 0.16, c1 * 0.46, c1 * 0.36, c1 * 0.35);
      r.setFootOffset(-1, c2 * 0.16, c2 * 0.46, c2 * 0.36, c2 * 0.35);
      tL.lerpVectors(LEG_DOWN_L, new THREE.Vector3(-0.24, 0.32, 0.92).normalize(), c1).normalize();
      sL.lerpVectors(LEG_DOWN_L, new THREE.Vector3(-0.10, -0.94, -0.32).normalize(), c1).normalize();
      tR.lerpVectors(LEG_DOWN_R, new THREE.Vector3(0.24, 0.32, 0.92).normalize(), c2).normalize();
      sR.lerpVectors(LEG_DOWN_R, new THREE.Vector3(0.10, -0.94, -0.32).normalize(), c2).normalize();
      r.poseLeg(-1, tR, sR);
      r.poseLeg(1, tL, sL);

      uR.lerpVectors(guardUR, new THREE.Vector3(0.12, -0.44, 0.89).normalize(), c1).normalize();
      lR.lerpVectors(guardLR, new THREE.Vector3(0.68, 0.62, 0.38).normalize(), c1).normalize();
      uL.lerpVectors(guardUL, new THREE.Vector3(-0.12, -0.44, 0.89).normalize(), c2).normalize();
      lL.lerpVectors(guardLL, new THREE.Vector3(-0.68, 0.62, 0.38).normalize(), c2).normalize();
      r.poseArm(-1, uR, lR, 1 + c1 * 0.14, 1 + c1 * 0.08, 0.84);
      r.poseArm(1, uL, lL, 1 + c2 * 0.14, 1 + c2 * 0.08, 0.84);
      r.animateEars(t, c2 - c1, Math.max(c1, c2) * 1.4, 1.75);
    },
  },
};

export function createMascotBodyExerciseScene(
  exerciseId: string,
  mascotTemplate: THREE.Group,
  envTexture: THREE.Texture,
  accentHex: string,
  mode: StudioThemeMode,
  enableShadows: boolean,
  setupLightsFn: (scene: THREE.Scene, m: StudioThemeMode, s: boolean) => StudioLightsController,
): StudioSceneHandle {
  const spec = MASCOT_BODY_CHOREOGRAPHIES[exerciseId] || MASCOT_BODY_CHOREOGRAPHIES.arm_cross_stretch;
  const scene = new THREE.Scene();
  scene.environment = envTexture;
  const lights = setupLightsFn(scene, mode, enableShadows);

  const rig = createQuaterniusMascotRig(mascotTemplate, accentHex, mode, enableShadows);
  scene.add(rig.root);

  const guideDisposables: Array<{ dispose: () => void }> = [];
  const guideCtrl = spec.buildGuides ? spec.buildGuides(rig, guideDisposables) : null;

  return createOrbitSceneHandle({
    scene,
    fov: 35,
    defaultOrbit: spec.defaultOrbit,
    cycleSec: spec.cycleSec,
    initialPhase: 0.27,
    onPhase(t, showGuides) {
      spec.update(rig, t);
      guideCtrl?.update(t, showGuides);
    },
    onApplyTheme(hex, m) {
      rig.applyTheme(hex, m);
      lights.update(m);
    },
    onDispose() {
      guideDisposables.forEach((d) => d.dispose());
      rig.dispose();
      lights.dispose();
    },
  });
}
