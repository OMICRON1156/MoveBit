import * as THREE from 'three';
import {
  createA1AcrylicMaterials,
  DEFAULT_ACRYLIC_CONC,
  enableAcrylicShadows,
  type A1AcrylicMaterials,
  type AcrylicPartConc,
  type AcrylicThemeMode,
} from './acrylicMaterials';

const NEG_Y = new THREE.Vector3(0, -1, 0);
const TMP_V = new THREE.Vector3();
const TMP_Q1 = new THREE.Quaternion();
const TMP_Q2 = new THREE.Quaternion();
const TMP_PARENT_Q = new THREE.Quaternion();
const TMP_INV = new THREE.Quaternion();

function aimLocalNegYInto(
  bone: THREE.Object3D,
  dirInParent: THREE.Vector3,
  rollRad: number,
  outQuat: THREE.Quaternion,
): void {
  TMP_V.copy(dirInParent).normalize();
  TMP_Q1.setFromUnitVectors(NEG_Y, TMP_V);
  if (rollRad !== 0) {
    TMP_Q2.setFromAxisAngle(NEG_Y, rollRad);
    TMP_Q1.multiply(TMP_Q2);
  }
  bone.quaternion.copy(TMP_Q1);
  outQuat.copy(TMP_Q1);
}

function aimChildNegY(
  childBone: THREE.Object3D,
  parentQuat: THREE.Quaternion,
  dirInGrandparent: THREE.Vector3,
  rollRad = 0,
): void {
  TMP_INV.copy(parentQuat).invert();
  TMP_V.copy(dirInGrandparent).normalize().applyQuaternion(TMP_INV);
  TMP_Q1.setFromUnitVectors(NEG_Y, TMP_V);
  if (rollRad !== 0) {
    TMP_Q2.setFromAxisAngle(NEG_Y, rollRad);
    TMP_Q1.multiply(TMP_Q2);
  }
  childBone.quaternion.copy(TMP_Q1);
}

const R_ARM = 0.066;
const L_UPPER = 0.235;
const L_FORE = 0.225;
const R_LEG = 0.078;
const L_THIGH = 0.265;
const L_SHIN = 0.265;

interface SharedBodyGeometries {
  stoolCyl: THREE.CylinderGeometry;
  floor: THREE.PlaneGeometry;
  torso: THREE.CapsuleGeometry;
  head: THREE.SphereGeometry;
  upperArm: THREE.CapsuleGeometry;
  foreArm: THREE.CapsuleGeometry;
  thigh: THREE.CapsuleGeometry;
  shin: THREE.CapsuleGeometry;
}

let sharedBodyGeos: SharedBodyGeometries | null = null;

function getSharedBodyGeometries(): SharedBodyGeometries {
  if (!sharedBodyGeos) {
    sharedBodyGeos = {
      stoolCyl: new THREE.CylinderGeometry(0.245, 0.245, 0.44, 32),
      floor: new THREE.PlaneGeometry(6.2, 6.2),
      torso: new THREE.CapsuleGeometry(0.205, 0.34, 12, 28),
      head: new THREE.SphereGeometry(0.205, 28, 20),
      upperArm: new THREE.CapsuleGeometry(R_ARM, L_UPPER, 8, 20),
      foreArm: new THREE.CapsuleGeometry(R_ARM * 0.962, L_FORE, 8, 20),
      thigh: new THREE.CapsuleGeometry(R_LEG, L_THIGH, 8, 20),
      shin: new THREE.CapsuleGeometry(R_LEG * 0.962, L_SHIN, 8, 20),
    };
  }
  return sharedBodyGeos;
}

export function disposeSharedBodyGeometries(): void {
  if (!sharedBodyGeos) return;
  Object.values(sharedBodyGeos).forEach((g) => g.dispose());
  sharedBodyGeos = null;
}

export interface A1ArmRig {
  sh: THREE.Group;
  el: THREE.Group;
  basePos: THREE.Vector3;
}

export interface A1LegRig {
  hip: THREE.Group;
  knee: THREE.Group;
  basePos: THREE.Vector3;
}

export interface A1AcrylicBodyRig {
  root: THREE.Group;
  stool: THREE.Group;
  pelvisGroup: THREE.Group;
  bodyPivot: THREE.Group;
  headPivot: THREE.Group;
  floor: THREE.Mesh;
  rightArm: A1ArmRig; // side = -1
  leftArm: A1ArmRig;  // side = +1
  rightLeg: A1LegRig;
  leftLeg: A1LegRig;
  mats: A1AcrylicMaterials;
  lThigh: number;
  lShin: number;
  poseArm: (
    side: -1 | 1,
    upperDir: THREE.Vector3,
    foreDir: THREE.Vector3,
    upperRoll?: number,
    foreRoll?: number,
  ) => void;
  poseLeg: (side: -1 | 1, thighDir: THREE.Vector3, shinDir: THREE.Vector3) => void;
  setSeatedNeutralLegs: () => void;
  setStandingNeutralLegs: (stanceHalfWidth?: number) => void;
  applyTheme: (accentHex: string, mode: AcrylicThemeMode, conc: AcrylicPartConc) => void;
  dispose: () => void;
}

const V_FWD = new THREE.Vector3(0, 0, 1);
const V_DOWN = new THREE.Vector3(0, -1, 0);

/**
 * Approved A1 Ultra-Simplified Pure-Capsule Frosted Acrylic Minimalist Human:
 * - Shares one set of geometries & pool-level materials across all 23 body scenes
 * - Zero neck, zero hair, zero face, zero sculpted hands or feet
 */
export function createA1AcrylicBodyRig(
  accentHex: string,
  mode: AcrylicThemeMode,
  seated: boolean,
  conc: AcrylicPartConc = DEFAULT_ACRYLIC_CONC,
  sharedMats?: A1AcrylicMaterials,
): A1AcrylicBodyRig {
  const ownsMats = !sharedMats;
  const mats = sharedMats || createA1AcrylicMaterials(accentHex, mode, conc);
  const geos = getSharedBodyGeometries();

  const root = new THREE.Group();

  // 1. Plain low-opacity frosted acrylic cylinder stool
  const stool = new THREE.Group();
  const stoolCyl = new THREE.Mesh(geos.stoolCyl, mats.props);
  stoolCyl.position.set(0, -0.44, -0.04);
  stoolCyl.renderOrder = 1;
  stool.add(stoolCyl);
  stool.visible = seated;
  root.add(stool);

  // Studio shadow plane
  const floor = new THREE.Mesh(geos.floor, mats.shadow);
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, seated ? -0.66 : -0.65, 0);
  floor.receiveShadow = true;
  root.add(floor);

  // 2. Pelvis + Body Pivot
  const pelvisGroup = new THREE.Group();
  root.add(pelvisGroup);

  const bodyPivot = new THREE.Group();
  pelvisGroup.add(bodyPivot);

  const torsoMesh = new THREE.Mesh(geos.torso, mats.torso);
  torsoMesh.scale.set(1.04, 1.0, 0.88);
  torsoMesh.position.set(0, 0.24, 0);
  torsoMesh.renderOrder = 2;
  bodyPivot.add(torsoMesh);

  // 3. Pure geometric sphere head floating cleanly above torso
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 0.655, 0);
  bodyPivot.add(headPivot);

  const headMesh = new THREE.Mesh(geos.head, mats.head);
  headMesh.position.set(0, 0.215, 0);
  headMesh.renderOrder = 3;
  headPivot.add(headMesh);

  // 4. Pure uniform straight cylindrical arms
  const buildArm = (side: -1 | 1): A1ArmRig => {
    const basePos = new THREE.Vector3(0.265 * side, 0.455, 0.0);
    const sh = new THREE.Group();
    sh.position.copy(basePos);
    bodyPivot.add(sh);

    const upper = new THREE.Mesh(geos.upperArm, mats.limbs);
    upper.position.set(0, -L_UPPER * 0.5, 0);
    upper.renderOrder = 4;
    sh.add(upper);

    const el = new THREE.Group();
    el.position.set(0, -L_UPPER, 0);
    sh.add(el);

    const fore = new THREE.Mesh(geos.foreArm, mats.limbs);
    fore.position.set(0, -L_FORE * 0.5, 0);
    fore.renderOrder = 5;
    el.add(fore);

    return { sh, el, basePos };
  };

  const rightArm = buildArm(-1);
  const leftArm = buildArm(1);

  // 5. Pure uniform straight cylindrical legs
  const buildLeg = (side: -1 | 1): A1LegRig => {
    const basePos = new THREE.Vector3(0.118 * side, -0.04, 0.0);
    const hip = new THREE.Group();
    hip.position.copy(basePos);
    pelvisGroup.add(hip);

    const thigh = new THREE.Mesh(geos.thigh, mats.limbs);
    thigh.position.set(0, -L_THIGH * 0.5, 0);
    thigh.renderOrder = 4;
    hip.add(thigh);

    const knee = new THREE.Group();
    knee.position.set(0, -L_THIGH, 0);
    hip.add(knee);

    const shin = new THREE.Mesh(geos.shin, mats.limbs);
    shin.position.set(0, -L_SHIN * 0.5, 0);
    shin.renderOrder = 5;
    knee.add(shin);

    return { hip, knee, basePos };
  };

  const rightLeg = buildLeg(-1);
  const leftLeg = buildLeg(1);

  const poseArm = (
    side: -1 | 1,
    upperDir: THREE.Vector3,
    foreDir: THREE.Vector3,
    upperRoll = 0,
    foreRoll = 0,
  ) => {
    const arm = side === -1 ? rightArm : leftArm;
    aimLocalNegYInto(arm.sh, upperDir, upperRoll, TMP_PARENT_Q);
    aimChildNegY(arm.el, TMP_PARENT_Q, foreDir, foreRoll);
  };

  const poseLeg = (side: -1 | 1, thighDir: THREE.Vector3, shinDir: THREE.Vector3) => {
    const leg = side === -1 ? rightLeg : leftLeg;
    aimLocalNegYInto(leg.hip, thighDir, 0, TMP_PARENT_Q);
    aimChildNegY(leg.knee, TMP_PARENT_Q, shinDir, 0);
  };

  const setSeatedNeutralLegs = () => {
    pelvisGroup.position.set(0, -0.18, 0);
    pelvisGroup.rotation.set(0, 0, 0);
    rightLeg.hip.position.set(-0.125, -0.02, 0.06);
    leftLeg.hip.position.set(0.125, -0.02, 0.06);
    poseLeg(-1, V_FWD, V_DOWN);
    poseLeg(1, V_FWD, V_DOWN);
  };

  const setStandingNeutralLegs = (stanceHalfWidth = 0.125) => {
    pelvisGroup.position.set(0, 0, 0);
    pelvisGroup.rotation.set(0, 0, 0);
    rightLeg.hip.position.set(-stanceHalfWidth, -0.04, 0);
    leftLeg.hip.position.set(stanceHalfWidth, -0.04, 0);
    poseLeg(-1, V_DOWN, V_DOWN);
    poseLeg(1, V_DOWN, V_DOWN);
  };

  if (seated) setSeatedNeutralLegs();
  else setStandingNeutralLegs();

  enableAcrylicShadows(root);

  return {
    root,
    stool,
    pelvisGroup,
    bodyPivot,
    headPivot,
    floor,
    rightArm,
    leftArm,
    rightLeg,
    leftLeg,
    mats,
    lThigh: L_THIGH,
    lShin: L_SHIN,
    poseArm,
    poseLeg,
    setSeatedNeutralLegs,
    setStandingNeutralLegs,
    applyTheme(hex, m, c) {
      if (ownsMats) mats.applyTheme(hex, m, c);
    },
    dispose() {
      if (ownsMats) mats.dispose();
    },
  };
}
