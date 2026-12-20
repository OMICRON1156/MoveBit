import * as THREE from 'three';
import {
  createOrbitSceneHandle,
  lerp,
  pulse,
  smoothstep,
  type A1AcrylicMaterials,
  type AcrylicLightsController,
  type AcrylicOrbit,
  type AcrylicPartConc,
  type AcrylicSceneHandle,
  type AcrylicThemeMode,
} from './acrylicMaterials';
import { createA1AcrylicBodyRig, type A1AcrylicBodyRig } from './acrylicBodyRig';

export interface BodyChoreographySpec {
  seated: boolean;
  cycleSec: number;
  defaultOrbit: AcrylicOrbit;
  buildGuides?: (
    rig: A1AcrylicBodyRig,
    disposables: Array<{ dispose: () => void }>,
  ) => {
    update: (t: number, visible: boolean) => void;
  };
  update: (rig: A1AcrylicBodyRig, t: number) => void;
}

const V_DOWN = new THREE.Vector3(0, -1, 0);

const SEATED_UR = new THREE.Vector3(-0.16, -0.94, 0.28).normalize();
const SEATED_FR = new THREE.Vector3(0.10, -0.45, 0.88).normalize();
const SEATED_UL = new THREE.Vector3(0.16, -0.94, 0.28).normalize();
const SEATED_FL = new THREE.Vector3(-0.10, -0.45, 0.88).normalize();

const STAND_UR = new THREE.Vector3(-0.12, -0.98, 0.08).normalize();
const STAND_FR = new THREE.Vector3(-0.06, -0.97, 0.20).normalize();
const STAND_UL = new THREE.Vector3(0.12, -0.98, 0.08).normalize();
const STAND_FL = new THREE.Vector3(0.06, -0.97, 0.20).normalize();

const uR = new THREE.Vector3();
const fR = new THREE.Vector3();
const uL = new THREE.Vector3();
const fL = new THREE.Vector3();
const tR = new THREE.Vector3();
const sR = new THREE.Vector3();
const tL = new THREE.Vector3();
const sL = new THREE.Vector3();

function setSeatedBase(p: A1AcrylicBodyRig, t: number) {
  p.setSeatedNeutralLegs();
  p.bodyPivot.position.set(0, Math.sin(t * Math.PI * 2) * 0.004, 0);
  p.bodyPivot.rotation.set(0, 0, 0);
  p.headPivot.position.set(0, 0.655, 0);
  p.headPivot.rotation.set(0, 0, 0);
  p.rightArm.sh.position.copy(p.rightArm.basePos);
  p.leftArm.sh.position.copy(p.leftArm.basePos);
  p.poseArm(-1, SEATED_UR, SEATED_FR);
  p.poseArm(1, SEATED_UL, SEATED_FL);
}

function setStandingBase(p: A1AcrylicBodyRig, stanceHalf = 0.13) {
  p.setStandingNeutralLegs(stanceHalf);
  p.bodyPivot.position.set(0, 0, 0);
  p.bodyPivot.rotation.set(0, 0, 0);
  p.headPivot.position.set(0, 0.655, 0);
  p.headPivot.rotation.set(0, 0, 0);
  p.rightArm.sh.position.copy(p.rightArm.basePos);
  p.leftArm.sh.position.copy(p.leftArm.basePos);
  p.poseArm(-1, STAND_UR, STAND_FR);
  p.poseArm(1, STAND_UL, STAND_FL);
}

function solveSagittalLeg(
  thighOut: THREE.Vector3,
  shinOut: THREE.Vector3,
  hipToAnkleZ: number,
  hipToAnkleY: number,
  outwardX = 0.03,
  L1 = 0.265,
  L2 = 0.265,
) {
  const dist = Math.min(L1 + L2 - 0.004, Math.max(0.14, Math.hypot(hipToAnkleZ, hipToAnkleY)));
  const baseAngle = Math.atan2(hipToAnkleZ, -hipToAnkleY);
  const cosAlpha = Math.max(-1, Math.min(1, (L1 * L1 + dist * dist - L2 * L2) / (2 * L1 * dist)));
  const alpha = Math.acos(cosAlpha);
  const thighAngle = baseAngle + alpha;
  const kneeZ = Math.sin(thighAngle) * L1;
  const kneeY = -Math.cos(thighAngle) * L1;
  thighOut.set(outwardX, kneeY, kneeZ).normalize();
  shinOut.set(-outwardX * 0.35, hipToAnkleY - kneeY, hipToAnkleZ - kneeZ).normalize();
}

export const BODY_CHOREOGRAPHIES: Record<string, BodyChoreographySpec> = {
  /* =================================================================
     1-8: SEATED MICRO RELAXATION EXERCISES
     ================================================================= */
  neck_turn: {
    seated: true,
    cycleSec: 4.4,
    defaultOrbit: { yaw: 0.18, pitch: 0.11, dist: 3.10, targetX: 0, targetY: 0.44, targetZ: 0 },
    buildGuides(p, disposables) {
      // Subtle horizontal turn arc in front of pure sphere head so left/right turn reads clearly without facial features!
      const buildTurnArc = (dirSign: -1 | 1) => {
        const g = new THREE.Group();
        const pts: THREE.Vector3[] = [];
        const rad = 0.30;
        for (let i = 0; i <= 18; i++) {
          const a = lerp(-0.32 * dirSign, 0.56 * dirSign, i / 18);
          pts.push(new THREE.Vector3(Math.sin(a) * rad, 0.87, Math.cos(a) * rad));
        }
        const arcGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 18, 0.007, 8, false);
        const coneGeo = new THREE.ConeGeometry(0.020, 0.052, 12);
        disposables.push(arcGeo, coneGeo);
        g.add(new THREE.Mesh(arcGeo, p.mats.guideLine));
        const last = pts[pts.length - 1];
        const prev = pts[pts.length - 2];
        const dir = new THREE.Vector3().subVectors(last, prev).normalize();
        const tip = new THREE.Mesh(coneGeo, p.mats.guideLine);
        tip.position.copy(last);
        tip.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
        g.add(tip);
        g.visible = false;
        p.bodyPivot.add(g);
        return g;
      };
      const arcR = buildTurnArc(-1);
      const arcL = buildTurnArc(1);
      return {
        update(t, visible) {
          const rightTurn = pulse(t, 0.05, 0.22, 0.34, 0.48);
          const leftTurn = pulse(t, 0.55, 0.72, 0.84, 0.97);
          arcR.visible = visible && rightTurn > 0.25;
          arcL.visible = visible && leftTurn > 0.25;
        },
      };
    },
    update(p, t) {
      setSeatedBase(p, t);
      const rightTurn = pulse(t, 0.05, 0.22, 0.34, 0.48);
      const leftTurn = pulse(t, 0.55, 0.72, 0.84, 0.97);
      const yaw = (rightTurn - leftTurn) * 0.72;
      p.headPivot.rotation.set(0.03, yaw, -yaw * 0.10);
      p.headPivot.position.set((leftTurn - rightTurn) * 0.025, 0.655, 0);
      p.bodyPivot.rotation.set(0, yaw * 0.14, 0);
    },
  },

  neck_tilt: {
    seated: true,
    cycleSec: 4.8,
    defaultOrbit: { yaw: 0.14, pitch: 0.10, dist: 3.15, targetX: 0, targetY: 0.42, targetZ: 0 },
    update(p, t) {
      setSeatedBase(p, t);
      const tiltR = pulse(t, 0.05, 0.20, 0.36, 0.48);
      const tiltL = pulse(t, 0.55, 0.70, 0.86, 0.97);
      const zTilt = (tiltR - tiltL) * 0.48;
      p.headPivot.rotation.set(0.02, 0, zTilt);
      p.headPivot.position.set((tiltL - tiltR) * 0.055, 0.655 - Math.abs(tiltR - tiltL) * 0.015, 0);
      p.leftArm.sh.position.y = p.leftArm.basePos.y - tiltR * 0.030;
      p.rightArm.sh.position.y = p.rightArm.basePos.y - tiltL * 0.030;
    },
  },

  neck_up: {
    seated: true,
    cycleSec: 4.4,
    defaultOrbit: { yaw: 0.92, pitch: 0.08, dist: 3.15, targetX: 0, targetY: 0.44, targetZ: 0 },
    buildGuides(p, disposables) {
      const g = new THREE.Group();
      const pts: THREE.Vector3[] = [];
      for (let i = 0; i <= 14; i++) {
        const a = lerp(0.05, 0.72, i / 14);
        pts.push(new THREE.Vector3(0, 0.86 + Math.sin(a) * 0.28, Math.cos(a) * 0.28));
      }
      const arcGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 14, 0.007, 8, false);
      const coneGeo = new THREE.ConeGeometry(0.020, 0.052, 12);
      disposables.push(arcGeo, coneGeo);
      g.add(new THREE.Mesh(arcGeo, p.mats.guideLine));
      const last = pts[pts.length - 1];
      const prev = pts[pts.length - 2];
      const dir = new THREE.Vector3().subVectors(last, prev).normalize();
      const tip = new THREE.Mesh(coneGeo, p.mats.guideLine);
      tip.position.copy(last);
      tip.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
      g.add(tip);
      g.visible = false;
      p.bodyPivot.add(g);
      return {
        update(t, visible) {
          const up = pulse(t, 0.10, 0.32, 0.68, 0.90);
          g.visible = visible && up > 0.25;
        },
      };
    },
    update(p, t) {
      setSeatedBase(p, t);
      const up = pulse(t, 0.10, 0.32, 0.68, 0.90);
      p.headPivot.rotation.set(-0.50 * up, 0, 0);
      p.headPivot.position.set(0, 0.655 + up * 0.015, -up * 0.05);
      p.bodyPivot.rotation.set(-0.08 * up, 0, 0);
    },
  },

  shoulder_shrug: {
    seated: true,
    cycleSec: 3.6,
    defaultOrbit: { yaw: 0.20, pitch: 0.10, dist: 3.30, targetX: 0, targetY: 0.36, targetZ: 0 },
    update(p, t) {
      setSeatedBase(p, t);
      const up = pulse(t, 0.08, 0.28, 0.54, 0.76);
      const liftY = up * 0.10;
      p.rightArm.sh.position.set(p.rightArm.basePos.x + up * 0.012, p.rightArm.basePos.y + liftY, p.rightArm.basePos.z);
      p.leftArm.sh.position.set(p.leftArm.basePos.x - up * 0.012, p.leftArm.basePos.y + liftY, p.leftArm.basePos.z);

      uR.set(-0.18, -0.96, 0.20).normalize();
      fR.set(0.06, -0.58, 0.81).normalize();
      uL.set(0.18, -0.96, 0.20).normalize();
      fL.set(-0.06, -0.58, 0.81).normalize();
      p.poseArm(-1, uR, fR);
      p.poseArm(1, uL, fL);
    },
  },

  shoulder_roll: {
    seated: true,
    cycleSec: 6.4,
    defaultOrbit: { yaw: 0.52, pitch: 0.12, dist: 3.35, targetX: 0, targetY: 0.34, targetZ: 0 },
    update(p, t) {
      setSeatedBase(p, t);
      const a = t < 0.5 ? (t / 0.5) * Math.PI * 2 : -((t - 0.5) / 0.5) * Math.PI * 2;
      const dy = Math.sin(a) * 0.075;
      const dz = Math.cos(a) * 0.072;
      p.rightArm.sh.position.set(p.rightArm.basePos.x, p.rightArm.basePos.y + dy, p.rightArm.basePos.z + dz);
      p.leftArm.sh.position.set(p.leftArm.basePos.x, p.leftArm.basePos.y + dy, p.leftArm.basePos.z + dz);

      uR.set(-0.22 - Math.cos(a) * 0.06, -0.93, 0.20 + Math.cos(a) * 0.14).normalize();
      fR.set(0.08, -0.52 + Math.sin(a) * 0.08, 0.85).normalize();
      uL.set(0.22 + Math.cos(a) * 0.06, -0.93, 0.20 + Math.cos(a) * 0.14).normalize();
      fL.set(-0.08, -0.52 + Math.sin(a) * 0.08, 0.85).normalize();
      p.poseArm(-1, uR, fR);
      p.poseArm(1, uL, fL);
    },
  },

  chest_open: {
    seated: true,
    cycleSec: 4.4,
    defaultOrbit: { yaw: 0.34, pitch: 0.12, dist: 3.55, targetX: 0, targetY: 0.28, targetZ: 0 },
    update(p, t) {
      setSeatedBase(p, t);
      const open = pulse(t, 0.08, 0.30, 0.66, 0.90);
      p.bodyPivot.rotation.set(-0.10 * open, 0, 0);
      p.headPivot.rotation.set(-0.06 * open, 0, 0);
      p.rightArm.sh.position.z = p.rightArm.basePos.z - open * 0.045;
      p.leftArm.sh.position.z = p.leftArm.basePos.z - open * 0.045;

      uR.set(-0.88, -0.08 + open * 0.12, lerp(0.46, -0.36, open)).normalize();
      fR.set(-0.12, 0.94, lerp(0.32, -0.26, open)).normalize();
      uL.set(0.88, -0.08 + open * 0.12, lerp(0.46, -0.36, open)).normalize();
      fL.set(0.12, 0.94, lerp(0.32, -0.26, open)).normalize();
      p.poseArm(-1, uR, fR);
      p.poseArm(1, uL, fL);
    },
  },

  overhead_stretch: {
    seated: true,
    cycleSec: 4.6,
    defaultOrbit: { yaw: 0.20, pitch: 0.10, dist: 3.80, targetX: 0, targetY: 0.38, targetZ: 0 },
    update(p, t) {
      setSeatedBase(p, t);
      const reach = pulse(t, 0.06, 0.28, 0.68, 0.92);
      const pulseTop = Math.sin(t * Math.PI * 4) * 0.014 * reach;
      p.bodyPivot.position.y = reach * 0.032 + pulseTop;
      p.bodyPivot.rotation.set(-0.05 * reach, 0, 0);
      p.rightArm.sh.position.y = p.rightArm.basePos.y + reach * 0.045;
      p.leftArm.sh.position.y = p.leftArm.basePos.y + reach * 0.045;

      const ang = lerp(-1.32, 1.38, reach);
      uR.set(-Math.cos(ang), Math.sin(ang), lerp(0.24, 0.08, reach)).normalize();
      fR.set(lerp(0.10, 0.16, reach), lerp(-0.45, 0.98, reach), lerp(0.88, 0.08, reach)).normalize();
      uL.set(Math.cos(ang), Math.sin(ang), lerp(0.24, 0.08, reach)).normalize();
      fL.set(lerp(-0.10, -0.16, reach), lerp(-0.45, 0.98, reach), lerp(0.88, 0.08, reach)).normalize();
      p.poseArm(-1, uR, fR);
      p.poseArm(1, uL, fL);
    },
  },

  seated_side: {
    seated: true,
    cycleSec: 5.8,
    defaultOrbit: { yaw: 0.18, pitch: 0.10, dist: 3.75, targetX: 0, targetY: 0.34, targetZ: 0 },
    update(p, t) {
      setSeatedBase(p, t);
      const pL = pulse(t, 0.05, 0.20, 0.36, 0.48);
      const pR = pulse(t, 0.55, 0.70, 0.86, 0.97);
      p.bodyPivot.rotation.set(0, 0, (pR - pL) * 0.26);
      p.headPivot.rotation.set(0, 0, (pR - pL) * 0.12);

      if (pL >= pR) {
        const ang = lerp(-1.3, 1.32, pL);
        uR.set(-Math.cos(ang), Math.sin(ang), lerp(0.25, 0.08, pL)).normalize();
        fR.set(lerp(0.10, 0.52, pL), lerp(-0.45, 0.84, pL), lerp(0.88, 0.08, pL)).normalize();
        uL.set(0.28, -0.92, 0.22).normalize();
        fL.set(-0.08, -0.78, 0.62).normalize();
        p.poseArm(-1, uR, fR);
        p.poseArm(1, uL, fL);
      } else {
        const ang = lerp(-1.3, 1.32, pR);
        uL.set(Math.cos(ang), Math.sin(ang), lerp(0.25, 0.08, pR)).normalize();
        fL.set(lerp(-0.10, -0.52, pR), lerp(-0.45, 0.84, pR), lerp(0.88, 0.08, pR)).normalize();
        uR.set(-0.28, -0.92, 0.22).normalize();
        fR.set(0.08, -0.78, 0.62).normalize();
        p.poseArm(-1, uR, fR);
        p.poseArm(1, uL, fL);
      }
    },
  },

  /* =================================================================
     9-14: SEATED UPPER-BODY & SHOULDER-BACK STRETCHES
     ================================================================= */
  arm_cross_stretch: {
    seated: true,
    cycleSec: 6.2,
    defaultOrbit: { yaw: 0.34, pitch: 0.12, dist: 3.48, targetX: 0, targetY: 0.16, targetZ: 0 },
    buildGuides(p, disposables) {
      const makeArc = (dirSign: -1 | 1) => {
        const g = new THREE.Group();
        const curve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(-0.18 * dirSign, 0.36, 0.42),
          new THREE.Vector3(0.0 * dirSign, 0.35, 0.47),
          new THREE.Vector3(0.18 * dirSign, 0.36, 0.43),
        ]);
        const geo = new THREE.TubeGeometry(curve, 20, 0.007, 8, false);
        const coneGeo = new THREE.ConeGeometry(0.020, 0.052, 12);
        disposables.push(geo, coneGeo);
        g.add(new THREE.Mesh(geo, p.mats.guideLine));
        const tip = new THREE.Mesh(coneGeo, p.mats.guideLine);
        tip.position.set(0.195 * dirSign, 0.362, 0.425);
        tip.rotation.z = (-Math.PI / 2) * dirSign;
        tip.rotation.y = 0.24 * dirSign;
        g.add(tip);
        g.visible = false;
        p.bodyPivot.add(g);
        return g;
      };
      const gR = makeArc(1);
      const gL = makeArc(-1);
      return {
        update(t, visible) {
          const pR = pulse(t, 0.04, 0.18, 0.36, 0.47);
          const pL = pulse(t, 0.54, 0.68, 0.86, 0.97);
          gR.visible = visible && pR > 0.55;
          gL.visible = visible && pL > 0.55;
        },
      };
    },
    update(p, t) {
      setSeatedBase(p, t);
      const pR = pulse(t, 0.04, 0.18, 0.36, 0.47);
      const pL = pulse(t, 0.54, 0.68, 0.86, 0.97);
      const deepR = pulse(t, 0.20, 0.27, 0.31, 0.37);
      const deepL = pulse(t, 0.70, 0.77, 0.81, 0.87);

      p.bodyPivot.rotation.set(0.01 * (pR + pL), (pR - pL) * 0.08 + (deepR - deepL) * 0.04, 0);
      p.headPivot.rotation.set(0.02, (pL - pR) * 0.14, (pL - pR) * 0.04);

      const sUpperR = new THREE.Vector3(0.62, -0.02, 0.78).normalize();
      const sForeR = new THREE.Vector3(0.98, 0.02, 0.18).normalize();
      const hUpperL = new THREE.Vector3(-0.42, -0.34, 0.84).normalize();
      const hForeL = new THREE.Vector3(-0.24, 0.86, 0.44).normalize();

      const sUpperL = new THREE.Vector3(-0.62, -0.02, 0.78).normalize();
      const sForeL = new THREE.Vector3(-0.98, 0.02, 0.18).normalize();
      const hUpperR = new THREE.Vector3(0.42, -0.34, 0.84).normalize();
      const hForeR = new THREE.Vector3(0.24, 0.86, 0.44).normalize();

      if (pR >= pL) {
        p.rightArm.sh.position.set(lerp(-0.265, -0.245, pR), 0.455, lerp(0, 0.06, pR));
        p.leftArm.sh.position.set(lerp(0.265, 0.255, pR), 0.455, lerp(0, 0.06, pR));
        uR.lerpVectors(SEATED_UR, sUpperR, pR);
        uR.x += deepR * 0.04;
        fR.lerpVectors(SEATED_FR, sForeR, pR);
        uL.lerpVectors(SEATED_UL, hUpperL, pR);
        fL.lerpVectors(SEATED_FL, hForeL, pR);
        fL.z -= deepR * 0.04;
        p.poseArm(-1, uR, fR);
        p.poseArm(1, uL, fL);
      } else {
        p.leftArm.sh.position.set(lerp(0.265, 0.245, pL), 0.455, lerp(0, 0.06, pL));
        p.rightArm.sh.position.set(lerp(-0.265, -0.255, pL), 0.455, lerp(0, 0.06, pL));
        uL.lerpVectors(SEATED_UL, sUpperL, pL);
        uL.x -= deepL * 0.04;
        fL.lerpVectors(SEATED_FL, sForeL, pL);
        uR.lerpVectors(SEATED_UR, hUpperR, pL);
        fR.lerpVectors(SEATED_FR, hForeR, pL);
        fR.z -= deepL * 0.04;
        p.poseArm(1, uL, fL);
        p.poseArm(-1, uR, fR);
      }
    },
  },

  triceps_stretch: {
    seated: true,
    cycleSec: 6.2,
    defaultOrbit: { yaw: 0.28, pitch: 0.12, dist: 3.70, targetX: 0, targetY: 0.34, targetZ: 0 },
    update(p, t) {
      setSeatedBase(p, t);
      const pR = pulse(t, 0.05, 0.20, 0.36, 0.47);
      const pL = pulse(t, 0.55, 0.70, 0.86, 0.97);
      const deepR = pulse(t, 0.22, 0.28, 0.32, 0.37);
      const deepL = pulse(t, 0.72, 0.78, 0.82, 0.87);

      p.headPivot.rotation.set(0.04 * (pR + pL), (pR - pL) * 0.08, 0);
      p.bodyPivot.rotation.set(0, 0, (pR - pL) * 0.05);

      if (pR >= pL) {
        const angR = lerp(-1.32, 1.44, pR);
        uR.set(-Math.cos(angR) * 0.62 - 0.10 * pR, Math.sin(angR), lerp(0.24, 0.04, pR)).normalize();
        fR.set(lerp(0.10, 0.42, pR), lerp(-0.45, -0.84, pR), lerp(0.88, -0.34, pR)).normalize();
        const angL = lerp(-1.32, 1.36, pR);
        uL.set(Math.cos(angL) * 0.78, Math.sin(angL), lerp(0.24, 0.14, pR)).normalize();
        fL.set(lerp(-0.10, -0.96, pR), lerp(-0.45, 0.24 - deepR * 0.10, pR), lerp(0.88, -0.06, pR)).normalize();
        p.poseArm(-1, uR, fR);
        p.poseArm(1, uL, fL);
      } else {
        const angL = lerp(-1.32, 1.44, pL);
        uL.set(Math.cos(angL) * 0.62 + 0.10 * pL, Math.sin(angL), lerp(0.24, 0.04, pL)).normalize();
        fL.set(lerp(-0.10, -0.42, pL), lerp(-0.45, -0.84, pL), lerp(0.88, -0.34, pL)).normalize();
        const angR = lerp(-1.32, 1.36, pL);
        uR.set(-Math.cos(angR) * 0.78, Math.sin(angR), lerp(0.24, 0.14, pL)).normalize();
        fR.set(lerp(0.10, 0.96, pL), lerp(-0.45, 0.24 - deepL * 0.10, pL), lerp(0.88, -0.06, pL)).normalize();
        p.poseArm(-1, uR, fR);
        p.poseArm(1, uL, fL);
      }
    },
  },

  forearm_stretch: {
    seated: true,
    cycleSec: 6.2,
    defaultOrbit: { yaw: 0.64, pitch: 0.14, dist: 3.55, targetX: 0, targetY: 0.22, targetZ: 0.08 },
    update(p, t) {
      setSeatedBase(p, t);
      const pR = pulse(t, 0.05, 0.19, 0.37, 0.48);
      const pL = pulse(t, 0.55, 0.69, 0.87, 0.97);
      const flexSwitch =
        smoothstep(0.26, 0.33, t) * (1 - smoothstep(0.45, 0.50, t)) + smoothstep(0.76, 0.83, t);

      if (pR >= pL) {
        p.rightArm.sh.position.z = lerp(0, 0.05, pR);
        uR.lerpVectors(SEATED_UR, new THREE.Vector3(0.20, -0.08, 0.97).normalize(), pR);
        fR.lerpVectors(SEATED_FR, new THREE.Vector3(0.14, lerp(0.06, -0.06, flexSwitch), 0.98).normalize(), pR);
        uL.lerpVectors(SEATED_UL, new THREE.Vector3(-0.34, -0.18, 0.92).normalize(), pR);
        fL.lerpVectors(SEATED_FL, new THREE.Vector3(-0.62, lerp(0.18, -0.10, flexSwitch), 0.76).normalize(), pR);
        p.poseArm(-1, uR, fR);
        p.poseArm(1, uL, fL);
      } else {
        p.leftArm.sh.position.z = lerp(0, 0.05, pL);
        uL.lerpVectors(SEATED_UL, new THREE.Vector3(-0.20, -0.08, 0.97).normalize(), pL);
        fL.lerpVectors(SEATED_FL, new THREE.Vector3(-0.14, lerp(0.06, -0.06, flexSwitch), 0.98).normalize(), pL);
        uR.lerpVectors(SEATED_UR, new THREE.Vector3(0.34, -0.18, 0.92).normalize(), pL);
        fR.lerpVectors(SEATED_FR, new THREE.Vector3(0.62, lerp(0.18, -0.10, flexSwitch), 0.76).normalize(), pL);
        p.poseArm(1, uL, fL);
        p.poseArm(-1, uR, fR);
      }
    },
  },

  upper_back_stretch: {
    seated: true,
    cycleSec: 4.8,
    defaultOrbit: { yaw: 0.68, pitch: 0.12, dist: 3.60, targetX: 0, targetY: 0.24, targetZ: 0.06 },
    update(p, t) {
      setSeatedBase(p, t);
      const push = pulse(t, 0.08, 0.30, 0.70, 0.92);
      p.bodyPivot.rotation.set(0.16 * push, 0, 0);
      p.headPivot.rotation.set(0.20 * push, 0, 0);
      p.rightArm.sh.position.z = lerp(0, 0.085, push);
      p.leftArm.sh.position.z = lerp(0, 0.085, push);

      uR.lerpVectors(SEATED_UR, new THREE.Vector3(0.24, 0.06, 0.97).normalize(), push);
      fR.lerpVectors(SEATED_FR, new THREE.Vector3(0.42, 0.04, 0.91).normalize(), push);
      uL.lerpVectors(SEATED_UL, new THREE.Vector3(-0.24, 0.06, 0.97).normalize(), push);
      fL.lerpVectors(SEATED_FL, new THREE.Vector3(-0.42, 0.04, 0.91).normalize(), push);
      p.poseArm(-1, uR, fR);
      p.poseArm(1, uL, fL);
    },
  },

  anterior_shoulder_stretch: {
    seated: true,
    cycleSec: 4.8,
    defaultOrbit: { yaw: 2.34, pitch: 0.14, dist: 3.58, targetX: 0, targetY: 0.24, targetZ: -0.04 },
    update(p, t) {
      setSeatedBase(p, t);
      const open = pulse(t, 0.08, 0.30, 0.70, 0.92);
      p.bodyPivot.rotation.set(-0.14 * open, 0, 0);
      p.headPivot.rotation.set(-0.08 * open, 0, 0);
      p.rightArm.sh.position.z = lerp(0, -0.055, open);
      p.leftArm.sh.position.z = lerp(0, -0.055, open);

      uR.lerpVectors(SEATED_UR, new THREE.Vector3(-0.20, -0.74, -0.64).normalize(), open);
      fR.lerpVectors(SEATED_FR, new THREE.Vector3(0.54, -0.58, -0.61).normalize(), open);
      uL.lerpVectors(SEATED_UL, new THREE.Vector3(0.20, -0.74, -0.64).normalize(), open);
      fL.lerpVectors(SEATED_FL, new THREE.Vector3(-0.54, -0.58, -0.61).normalize(), open);
      p.poseArm(-1, uR, fR);
      p.poseArm(1, uL, fL);
    },
  },

  shoulder_touch_twist: {
    seated: true,
    cycleSec: 6.8,
    defaultOrbit: { yaw: 0.34, pitch: 0.13, dist: 3.70, targetX: 0, targetY: 0.30, targetZ: 0 },
    update(p, t) {
      setSeatedBase(p, t);
      const hold1 = pulse(t, 0.04, 0.16, 0.40, 0.49);
      const twist1 = pulse(t, 0.18, 0.27, 0.36, 0.43);
      const hold2 = pulse(t, 0.53, 0.65, 0.89, 0.98);
      const twist2 = pulse(t, 0.67, 0.76, 0.85, 0.92);

      if (hold1 >= hold2) {
        const angR = lerp(-1.32, 1.32, hold1);
        uR.set(-Math.cos(angR) * 0.86 - 0.16 * hold1, Math.sin(angR), lerp(0.24, -0.10, hold1)).normalize();
        fR.set(lerp(0.10, 0.62, hold1), lerp(-0.45, -0.66, hold1), lerp(0.88, -0.42, hold1)).normalize();

        uL.lerpVectors(SEATED_UL, new THREE.Vector3(-0.56, -0.34, 0.75).normalize(), hold1);
        fL.lerpVectors(SEATED_FL, new THREE.Vector3(-0.78, 0.54, -0.30).normalize(), hold1);
        p.poseArm(-1, uR, fR);
        p.poseArm(1, uL, fL);

        p.bodyPivot.rotation.set(0.08 * twist1, -0.32 * twist1, -0.28 * twist1);
        p.headPivot.rotation.set(0.06 * twist1, -0.16 * twist1, -0.12 * twist1);
      } else {
        const angL = lerp(-1.32, 1.32, hold2);
        uL.set(Math.cos(angL) * 0.86 + 0.16 * hold2, Math.sin(angL), lerp(0.24, -0.10, hold2)).normalize();
        fL.set(lerp(-0.10, -0.62, hold2), lerp(-0.45, -0.66, hold2), lerp(0.88, -0.42, hold2)).normalize();

        uR.lerpVectors(SEATED_UR, new THREE.Vector3(0.56, -0.34, 0.75).normalize(), hold2);
        fR.lerpVectors(SEATED_FR, new THREE.Vector3(0.78, 0.54, -0.30).normalize(), hold2);
        p.poseArm(-1, uR, fR);
        p.poseArm(1, uL, fL);

        p.bodyPivot.rotation.set(0.08 * twist2, 0.32 * twist2, 0.28 * twist2);
        p.headPivot.rotation.set(0.06 * twist2, 0.16 * twist2, 0.12 * twist2);
      }
    },
  },

  /* =================================================================
     15-23: STANDING ACTIVE WORKOUT EXERCISES (calf_raise uses dedicated FootRig!)
     ================================================================= */
  squat: {
    seated: false,
    cycleSec: 3.4,
    defaultOrbit: { yaw: 0.56, pitch: 0.12, dist: 3.65, targetX: 0, targetY: 0.18, targetZ: 0 },
    update(p, t) {
      setStandingBase(p, 0.135);
      const down = pulse(t, 0.08, 0.40, 0.56, 0.90);
      const hipDrop = down * 0.21;
      const hipBack = -down * 0.14;
      p.pelvisGroup.position.set(0, -hipDrop, hipBack);
      p.bodyPivot.rotation.set(0.24 * down, 0, 0);
      p.headPivot.rotation.set(-0.18 * down, 0, 0);

      const dy = -(p.lThigh + p.lShin) + hipDrop;
      const dz = -hipBack;
      solveSagittalLeg(tR, sR, dz, dy, -0.03, p.lThigh, p.lShin);
      solveSagittalLeg(tL, sL, dz, dy, 0.03, p.lThigh, p.lShin);
      p.poseLeg(-1, tR, sR);
      p.poseLeg(1, tL, sL);

      uR.lerpVectors(STAND_UR, new THREE.Vector3(-0.08, -0.08, 0.99).normalize(), down);
      fR.lerpVectors(STAND_FR, new THREE.Vector3(0.02, -0.04, 1.0).normalize(), down);
      uL.lerpVectors(STAND_UL, new THREE.Vector3(0.08, -0.08, 0.99).normalize(), down);
      fL.lerpVectors(STAND_FL, new THREE.Vector3(-0.02, -0.04, 1.0).normalize(), down);
      p.poseArm(-1, uR, fR);
      p.poseArm(1, uL, fL);
    },
  },

  jumping_jack: {
    seated: false,
    cycleSec: 2.2,
    defaultOrbit: { yaw: 0.14, pitch: 0.10, dist: 3.90, targetX: 0, targetY: 0.24, targetZ: 0 },
    update(p, t) {
      setStandingBase(p, 0.125);
      const open = pulse(t, 0.06, 0.38, 0.54, 0.88);
      const hop = Math.sin(Math.min(1, open * 2) * Math.PI) * 0.045;
      p.pelvisGroup.position.set(0, hop - open * 0.02, 0);

      const legSplay = open * 0.36;
      tR.set(-legSplay, -Math.cos(legSplay), 0.04).normalize();
      sR.set(-legSplay * 0.92, -Math.cos(legSplay), 0.02).normalize();
      tL.set(legSplay, -Math.cos(legSplay), 0.04).normalize();
      sL.set(legSplay * 0.92, -Math.cos(legSplay), 0.02).normalize();
      p.poseLeg(-1, tR, sR);
      p.poseLeg(1, tL, sL);

      const armAng = lerp(-1.40, 1.28, open);
      uR.set(-Math.cos(armAng), Math.sin(armAng), 0.10).normalize();
      fR.set(-Math.cos(armAng + 0.15 * open), Math.sin(armAng + 0.15 * open), 0.12).normalize();
      uL.set(Math.cos(armAng), Math.sin(armAng), 0.10).normalize();
      fL.set(Math.cos(armAng + 0.15 * open), Math.sin(armAng + 0.15 * open), 0.12).normalize();
      p.poseArm(-1, uR, fR);
      p.poseArm(1, uL, fL);
    },
  },

  high_knees: {
    seated: false,
    cycleSec: 2.0,
    defaultOrbit: { yaw: 0.54, pitch: 0.10, dist: 3.75, targetX: 0, targetY: 0.20, targetZ: 0 },
    update(p, t) {
      setStandingBase(p, 0.125);
      const liftR = pulse(t, 0.02, 0.22, 0.30, 0.48);
      const liftL = pulse(t, 0.52, 0.72, 0.80, 0.98);
      const bounce = (liftR + liftL) * 0.032;
      p.pelvisGroup.position.set(0, bounce, 0);
      p.bodyPivot.rotation.set(0.04, (liftL - liftR) * 0.14, (liftR - liftL) * 0.04);

      tR.lerpVectors(V_DOWN, new THREE.Vector3(-0.04, 0.16, 0.98).normalize(), liftR);
      sR.lerpVectors(V_DOWN, new THREE.Vector3(-0.04, -0.96, -0.26).normalize(), liftR);
      tL.lerpVectors(V_DOWN, new THREE.Vector3(0.04, 0.16, 0.98).normalize(), liftL);
      sL.lerpVectors(V_DOWN, new THREE.Vector3(0.04, -0.96, -0.26).normalize(), liftL);
      p.poseLeg(-1, tR, sR);
      p.poseLeg(1, tL, sL);

      const swingR = liftL - liftR;
      const swingL = liftR - liftL;
      uR.set(-0.16, -0.82 + swingR * 0.18, 0.12 + swingR * 0.58).normalize();
      fR.set(0.08, -0.20 + swingR * 0.62, 0.84 + swingR * 0.12).normalize();
      uL.set(0.16, -0.82 + swingL * 0.18, 0.12 + swingL * 0.58).normalize();
      fL.set(-0.08, -0.20 + swingL * 0.62, 0.84 + swingL * 0.12).normalize();
      p.poseArm(-1, uR, fR);
      p.poseArm(1, uL, fL);
    },
  },

  arm_windmill: {
    seated: false,
    cycleSec: 2.8,
    defaultOrbit: { yaw: 0.44, pitch: 0.10, dist: 3.90, targetX: 0, targetY: 0.24, targetZ: 0 },
    update(p, t) {
      setStandingBase(p, 0.135);
      const aR = t * Math.PI * 2;
      const aL = aR + Math.PI;
      p.bodyPivot.rotation.set(0, Math.sin(aR) * 0.18, 0);
      p.headPivot.rotation.set(0, -Math.sin(aR) * 0.12, 0);

      uR.set(-0.24, Math.sin(aR), Math.cos(aR)).normalize();
      fR.set(-0.20, Math.sin(aR + 0.08), Math.cos(aR + 0.08)).normalize();
      uL.set(0.24, Math.sin(aL), Math.cos(aL)).normalize();
      fL.set(0.20, Math.sin(aL + 0.08), Math.cos(aL + 0.08)).normalize();
      p.poseArm(-1, uR, fR);
      p.poseArm(1, uL, fL);
    },
  },

  standing_lunge: {
    seated: false,
    cycleSec: 4.6,
    defaultOrbit: { yaw: 0.88, pitch: 0.10, dist: 3.85, targetX: 0, targetY: 0.18, targetZ: 0 },
    update(p, t) {
      setStandingBase(p, 0.125);
      const lungeR = pulse(t, 0.04, 0.20, 0.34, 0.48);
      const lungeL = pulse(t, 0.54, 0.70, 0.84, 0.98);
      const depth = Math.max(lungeR, lungeL);

      p.pelvisGroup.position.set(0, -depth * 0.18, 0);
      p.bodyPivot.rotation.set(0.06 * depth, 0, 0);

      uR.set(-0.56, -0.78, 0.06).normalize();
      fR.set(0.68, -0.68, 0.26).normalize();
      uL.set(0.56, -0.78, 0.06).normalize();
      fL.set(-0.68, -0.68, 0.26).normalize();
      p.poseArm(-1, uR, fR);
      p.poseArm(1, uL, fL);

      const dy = -(p.lThigh + p.lShin) + depth * 0.18;
      if (lungeR >= lungeL) {
        solveSagittalLeg(tR, sR, 0.24 * lungeR, dy, -0.02, p.lThigh, p.lShin);
        tL.lerpVectors(V_DOWN, new THREE.Vector3(0.02, -0.84, -0.54).normalize(), lungeR);
        sL.lerpVectors(V_DOWN, new THREE.Vector3(0.02, -0.45, -0.89).normalize(), lungeR);
        p.poseLeg(-1, tR, sR);
        p.poseLeg(1, tL, sL);
      } else {
        solveSagittalLeg(tL, sL, 0.24 * lungeL, dy, 0.02, p.lThigh, p.lShin);
        tR.lerpVectors(V_DOWN, new THREE.Vector3(-0.02, -0.84, -0.54).normalize(), lungeL);
        sR.lerpVectors(V_DOWN, new THREE.Vector3(-0.02, -0.45, -0.89).normalize(), lungeL);
        p.poseLeg(1, tL, sL);
        p.poseLeg(-1, tR, sR);
      }
    },
  },

  standing_side: {
    seated: false,
    cycleSec: 5.8,
    defaultOrbit: { yaw: 0.14, pitch: 0.10, dist: 3.85, targetX: 0, targetY: 0.24, targetZ: 0 },
    update(p, t) {
      setStandingBase(p, 0.14);
      const pL = pulse(t, 0.05, 0.20, 0.36, 0.48);
      const pR = pulse(t, 0.55, 0.70, 0.86, 0.97);
      p.bodyPivot.rotation.set(0, 0, (pR - pL) * 0.30);
      p.headPivot.rotation.set(0, 0, (pR - pL) * 0.14);

      if (pL >= pR) {
        const ang = lerp(-1.38, 1.34, pL);
        uR.set(-Math.cos(ang), Math.sin(ang), 0.10).normalize();
        fR.set(lerp(-0.06, 0.58, pL), lerp(-0.97, 0.80, pL), lerp(0.20, 0.08, pL)).normalize();
        uL.set(0.22, -0.96, 0.08).normalize();
        fL.set(0.08, -0.98, 0.12).normalize();
        p.poseArm(-1, uR, fR);
        p.poseArm(1, uL, fL);
      } else {
        const ang = lerp(-1.38, 1.34, pR);
        uL.set(Math.cos(ang), Math.sin(ang), 0.10).normalize();
        fL.set(lerp(0.06, -0.58, pR), lerp(-0.97, 0.80, pR), lerp(0.20, 0.08, pR)).normalize();
        uR.set(-0.22, -0.96, 0.08).normalize();
        fR.set(-0.08, -0.98, 0.12).normalize();
        p.poseArm(-1, uR, fR);
        p.poseArm(1, uL, fL);
      }
    },
  },

  torso_twist: {
    seated: false,
    cycleSec: 3.8,
    defaultOrbit: { yaw: 0.18, pitch: 0.11, dist: 3.70, targetX: 0, targetY: 0.20, targetZ: 0 },
    update(p, t) {
      setStandingBase(p, 0.14);
      const yaw = Math.sin(t * Math.PI * 2) * 0.72;
      p.bodyPivot.rotation.set(0, yaw, 0);
      p.headPivot.rotation.set(0, yaw * 0.25, 0);

      uR.set(-0.72, -0.26, 0.64).normalize();
      fR.set(0.94, 0.06, 0.34).normalize();
      uL.set(0.72, -0.26, 0.64).normalize();
      fL.set(-0.94, 0.04, 0.34).normalize();
      p.poseArm(-1, uR, fR);
      p.poseArm(1, uL, fL);
    },
  },

  w_back_pull: {
    seated: false,
    cycleSec: 3.4,
    defaultOrbit: { yaw: 0.20, pitch: 0.10, dist: 3.85, targetX: 0, targetY: 0.24, targetZ: 0 },
    update(p, t) {
      setStandingBase(p, 0.135);
      const pull = pulse(t, 0.12, 0.42, 0.62, 0.90);
      p.bodyPivot.rotation.set(-0.08 * pull, 0, 0);
      p.rightArm.sh.position.z = lerp(0, -0.04, pull);
      p.leftArm.sh.position.z = lerp(0, -0.04, pull);

      uR.lerpVectors(
        new THREE.Vector3(-0.46, 0.88, 0.10).normalize(),
        new THREE.Vector3(-0.78, -0.52, -0.34).normalize(),
        pull,
      ).normalize();
      fR.lerpVectors(
        new THREE.Vector3(-0.34, 0.93, 0.10).normalize(),
        new THREE.Vector3(-0.24, 0.94, -0.24).normalize(),
        pull,
      ).normalize();

      uL.lerpVectors(
        new THREE.Vector3(0.46, 0.88, 0.10).normalize(),
        new THREE.Vector3(0.78, -0.52, -0.34).normalize(),
        pull,
      ).normalize();
      fL.lerpVectors(
        new THREE.Vector3(0.34, 0.93, 0.10).normalize(),
        new THREE.Vector3(0.24, 0.94, -0.24).normalize(),
        pull,
      ).normalize();
      p.poseArm(-1, uR, fR);
      p.poseArm(1, uL, fL);
    },
  },

  cross_knee: {
    seated: false,
    cycleSec: 3.0,
    defaultOrbit: { yaw: 0.26, pitch: 0.10, dist: 3.85, targetX: 0, targetY: 0.20, targetZ: 0 },
    update(p, t) {
      setStandingBase(p, 0.135);
      const c1 = pulse(t, 0.04, 0.22, 0.30, 0.46);
      const c2 = pulse(t, 0.54, 0.72, 0.80, 0.96);

      const guardUR = new THREE.Vector3(-0.84, 0.42, 0.34).normalize();
      const guardFR = new THREE.Vector3(0.56, 0.78, 0.28).normalize();
      const guardUL = new THREE.Vector3(0.84, 0.42, 0.34).normalize();
      const guardFL = new THREE.Vector3(-0.56, 0.78, 0.28).normalize();

      p.bodyPivot.rotation.set(0.22 * (c1 + c2), (c1 - c2) * 0.46, (c2 - c1) * 0.18);
      p.headPivot.rotation.set(-0.10 * (c1 + c2), (c2 - c1) * 0.20, 0);

      tL.lerpVectors(V_DOWN, new THREE.Vector3(-0.22, 0.34, 0.91).normalize(), c1);
      sL.lerpVectors(V_DOWN, new THREE.Vector3(-0.08, -0.94, -0.32).normalize(), c1);
      tR.lerpVectors(V_DOWN, new THREE.Vector3(0.22, 0.34, 0.91).normalize(), c2);
      sR.lerpVectors(V_DOWN, new THREE.Vector3(0.08, -0.94, -0.32).normalize(), c2);
      p.poseLeg(-1, tR, sR);
      p.poseLeg(1, tL, sL);

      uR.lerpVectors(guardUR, new THREE.Vector3(-0.24, -0.46, 0.85).normalize(), c1);
      fR.lerpVectors(guardFR, new THREE.Vector3(0.68, 0.64, 0.36).normalize(), c1);
      uL.lerpVectors(guardUL, new THREE.Vector3(0.24, -0.46, 0.85).normalize(), c2);
      fL.lerpVectors(guardFL, new THREE.Vector3(-0.68, 0.64, 0.36).normalize(), c2);
      p.poseArm(-1, uR, fR);
      p.poseArm(1, uL, fL);
    },
  },
};

export function createAcrylicBodyExerciseScene(
  exerciseId: string,
  envTexture: THREE.Texture,
  accentHex: string,
  mode: AcrylicThemeMode,
  conc: AcrylicPartConc,
  setupLightsFn: (scene: THREE.Scene, m: AcrylicThemeMode) => AcrylicLightsController,
  sharedMats?: A1AcrylicMaterials,
): AcrylicSceneHandle {
  const spec = BODY_CHOREOGRAPHIES[exerciseId] || BODY_CHOREOGRAPHIES.arm_cross_stretch;
  const scene = new THREE.Scene();
  scene.environment = envTexture;
  const lights = setupLightsFn(scene, mode);

  const rig = createA1AcrylicBodyRig(accentHex, mode, spec.seated, conc, sharedMats);
  scene.add(rig.root);

  const guideDisposables: Array<{ dispose: () => void }> = [];
  const guideCtrl = spec.buildGuides ? spec.buildGuides(rig, guideDisposables) : null;

  return createOrbitSceneHandle({
    scene,
    fov: 30,
    defaultOrbit: spec.defaultOrbit,
    cycleSec: spec.cycleSec,
    initialPhase: 0.26,
    onPhase(t, showGuides) {
      spec.update(rig, t);
      guideCtrl?.update(t, showGuides);
    },
    onApplyTheme(hex, m, c) {
      rig.applyTheme(hex, m, c);
      lights.update(m);
    },
    onDispose() {
      guideDisposables.forEach((d) => d.dispose());
      rig.dispose();
      lights.dispose();
    },
  });
}
