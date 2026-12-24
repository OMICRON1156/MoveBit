import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import {
  deriveMascotPalette,
  lerp,
  type StudioThemeMode,
} from './mascotMaterials';

const _tmpV1 = new THREE.Vector3();
const _tmpV2 = new THREE.Vector3();
const _tmpQ1 = new THREE.Quaternion();
const _tmpQ2 = new THREE.Quaternion();
const _tmpQ3 = new THREE.Quaternion();
const _tmpQ4 = new THREE.Quaternion();
const _localY = new THREE.Vector3(0, 1, 0);

function normBoneKey(name: string): string {
  return String(name || '').replace(/\./g, '');
}

export interface QuaterniusMascotRig {
  root: THREE.Group;
  guideMat: THREE.MeshStandardMaterial;
  resetPose: () => void;
  getBone: (name: string) => THREE.Bone | undefined;
  getRestPos: (name: string) => THREE.Vector3 | undefined;
  setBodyOffset: (dx: number, dy: number, dz: number) => void;
  setFootOffset: (side: -1 | 1, dx: number, dy: number, dz: number, pitchX?: number) => void;
  setShoulderOffset: (side: -1 | 1, dx: number, dy: number, dz: number) => void;
  rotateBoneWorld: (name: string, rx: number, ry: number, rz: number) => void;
  aimBoneWorld: (name: string, targetWorldDir: THREE.Vector3, twistRad?: number) => void;
  poseArm: (
    side: -1 | 1,
    upperDir: THREE.Vector3,
    lowerDir: THREE.Vector3,
    upperReach?: number,
    lowerReach?: number,
    fistScale?: number,
  ) => void;
  poseLeg: (side: -1 | 1, upperDir: THREE.Vector3, lowerDir: THREE.Vector3) => void;
  animateEars: (t: number, tiltBias: number, intensity: number, bounceMult?: number) => void;
  applyTheme: (accentHex: string, mode: StudioThemeMode) => void;
  dispose: () => void;
}

/**
 * Instantiates a GPU-buffer-sharing clone of the CC0 Quaternius Platformer Mascot
 * with soft vinyl-clay matte materials, MoveBit theme sync, minimalist floor pad,
 * expressive floppy ears, and world-space limb posing.
 */
export function createQuaterniusMascotRig(
  template: THREE.Group,
  accentHex: string,
  mode: StudioThemeMode,
  enableShadows: boolean,
): QuaterniusMascotRig {
  const root = new THREE.Group();
  root.name = 'QuaterniusMascotRig';

  const modelRoot = cloneSkinned(template) as THREE.Group;
  root.add(modelRoot);

  // Collect ONLY real THREE.Bone objects (GLTFLoader strips dots: UpperArm.R -> UpperArmR)
  const bones: Record<string, THREE.Bone> = {};
  const restPos: Record<string, THREE.Vector3> = {};
  const restQuat: Record<string, THREE.Quaternion> = {};
  const restScale: Record<string, THREE.Vector3> = {};

  modelRoot.updateMatrixWorld(true);
  modelRoot.traverse((obj) => {
    if ((obj as THREE.Bone).isBone) {
      const b = obj as THREE.Bone;
      const key = normBoneKey(b.name);
      bones[key] = b;
      restPos[key] = b.position.clone();
      restQuat[key] = b.quaternion.clone();
      restScale[key] = b.scale.clone();
    }
    const mesh = obj as THREE.Mesh;
    if (mesh.isMesh) {
      mesh.castShadow = enableShadows;
      mesh.receiveShadow = enableShadows;
      mesh.frustumCulled = false;
    }
  });

  // Soft designer-toy vinyl matte materials (zero harsh Blender metalness glare)
  const matSlots: Record<string, THREE.MeshStandardMaterial> = {
    Main: new THREE.MeshStandardMaterial({ roughness: 0.58, metalness: 0.02 }),
    Main_Light: new THREE.MeshStandardMaterial({ roughness: 0.64, metalness: 0.01 }),
    Main2: new THREE.MeshStandardMaterial({ roughness: 0.54, metalness: 0.02 }),
    EyeColor: new THREE.MeshStandardMaterial({ color: 0x1e2230, roughness: 0.14, metalness: 0.05 }),
    White: new THREE.MeshStandardMaterial({ color: 0xfffdfb, roughness: 0.36, metalness: 0.01 }),
    Black: new THREE.MeshStandardMaterial({ color: 0x171b26, roughness: 0.16, metalness: 0.04 }),
  };

  modelRoot.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    const swap = (m: THREE.Material) => (m && m.name && matSlots[m.name] ? matSlots[m.name] : m);
    mesh.material = Array.isArray(mesh.material) ? mesh.material.map(swap) : swap(mesh.material);
  });

  // Minimalist rounded studio floor pad underneath mascot (clean, zero clipping)
  const padTopMat = new THREE.MeshStandardMaterial({
    color: 0x242b3d,
    roughness: 0.72,
    metalness: 0.02,
    transparent: true,
    opacity: 0.86,
  });
  const padRimMat = new THREE.MeshStandardMaterial({
    color: 0x3e4863,
    roughness: 0.54,
    metalness: 0.04,
    transparent: true,
    opacity: 0.75,
  });
  const floorMat = new THREE.MeshStandardMaterial({
    color: 0x090c14,
    roughness: 0.94,
    metalness: 0,
    transparent: true,
    opacity: 0.42,
  });
  const guideMat = new THREE.MeshStandardMaterial({
    color: 0xff8a98,
    emissive: 0xff8a98,
    emissiveIntensity: 0.34,
    roughness: 0.32,
    metalness: 0.04,
    transparent: true,
    opacity: 0.90,
  });

  const padCylGeo = new THREE.CylinderGeometry(1.18, 1.24, 0.10, 40);
  const padRimGeo = new THREE.TorusGeometry(1.18, 0.036, 12, 48);
  const floorGeo = new THREE.CircleGeometry(1.85, 40);

  const padCyl = new THREE.Mesh(padCylGeo, padTopMat);
  padCyl.position.set(0, -0.05, 0.04);
  padCyl.receiveShadow = enableShadows;
  const padRim = new THREE.Mesh(padRimGeo, padRimMat);
  padRim.rotation.x = Math.PI / 2;
  padRim.position.set(0, -0.01, 0.04);
  const floorDisc = new THREE.Mesh(floorGeo, floorMat);
  floorDisc.rotation.x = -Math.PI / 2;
  floorDisc.position.set(0, -0.102, 0.04);
  floorDisc.receiveShadow = enableShadows;
  root.add(padCyl, padRim, floorDisc);

  const getBone = (name: string) => bones[normBoneKey(name)];
  const getRestPos = (name: string) => restPos[normBoneKey(name)];

  const applyTheme = (hex: string, mMode: StudioThemeMode) => {
    const pal = deriveMascotPalette(hex);
    matSlots.Main.color.set(pal.main);
    matSlots.Main_Light.color.set(pal.mainLight);
    matSlots.Main2.color.set(pal.main2);
    guideMat.color.set(pal.guide);
    guideMat.emissive.set(pal.guide);

    if (mMode === 'light') {
      padTopMat.color.set('#EAE5DC');
      padRimMat.color.set('#D2CBBF');
      floorMat.color.set('#9A948A');
      floorMat.opacity = 0.20;
    } else {
      padTopMat.color.set('#242B3D');
      padRimMat.color.set('#3E4863');
      floorMat.color.set('#090C14');
      floorMat.opacity = 0.44;
    }
  };
  applyTheme(accentHex, mode);

  const resetPose = () => {
    for (const [key, bone] of Object.entries(bones)) {
      bone.position.copy(restPos[key]);
      bone.quaternion.copy(restQuat[key]);
      bone.scale.copy(restScale[key]);
    }
    modelRoot.updateMatrixWorld(true);
  };

  // Offsets are specified in world units (automatically converted to CharacterArmature's 1/100 bone space)
  const setBodyOffset = (dx: number, dy: number, dz: number) => {
    const body = getBone('Body');
    const rBody = getRestPos('Body');
    if (body && rBody) {
      body.position.set(rBody.x + dx * 0.01, rBody.y + dy * 0.01, rBody.z + dz * 0.01);
      body.updateMatrixWorld(true);
    }
  };

  const setFootOffset = (side: -1 | 1, dx: number, dy: number, dz: number, pitchX = 0) => {
    const nm = side < 0 ? 'FootR' : 'FootL';
    const foot = getBone(nm);
    const rFoot = getRestPos(nm);
    if (!foot || !rFoot) return;
    foot.position.set(rFoot.x + dx * 0.01, rFoot.y + dy * 0.01, rFoot.z + dz * 0.01);
    if (Math.abs(pitchX) > 1e-4) {
      rotateBoneWorld(nm, pitchX, 0, 0);
    } else {
      foot.updateMatrixWorld(true);
    }
  };

  const setShoulderOffset = (side: -1 | 1, dx: number, dy: number, dz: number) => {
    const nm = side < 0 ? 'ShoulderR' : 'ShoulderL';
    const sh = getBone(nm);
    const rSh = getRestPos(nm);
    if (!sh || !rSh) return;
    sh.position.set(rSh.x + dx * 0.01, rSh.y + dy * 0.01, rSh.z + dz * 0.01);
    sh.updateMatrixWorld(true);
  };

  const rotateBoneWorld = (name: string, rx: number, ry: number, rz: number) => {
    const b = getBone(name);
    if (!b || !b.parent) return;
    b.parent.updateMatrixWorld(true);
    b.parent.getWorldQuaternion(_tmpQ1);
    const invParent = _tmpQ2.copy(_tmpQ1).invert();
    _tmpQ3.setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ'));
    const currWorld = _tmpQ4.copy(_tmpQ1).multiply(b.quaternion);
    const nextWorld = _tmpQ3.multiply(currWorld);
    b.quaternion.copy(invParent).multiply(nextWorld);
    b.updateMatrixWorld(true);
  };

  const aimBoneWorld = (name: string, targetWorldDir: THREE.Vector3, twistRad = 0) => {
    const b = getBone(name);
    if (!b || !b.parent) return;
    b.parent.updateMatrixWorld(true);
    b.parent.getWorldQuaternion(_tmpQ1);
    const currWorldQ = _tmpQ2.copy(_tmpQ1).multiply(b.quaternion);
    const currY = _tmpV1.copy(_localY).applyQuaternion(currWorldQ).normalize();
    const wantY = _tmpV2.copy(targetWorldDir).normalize();

    _tmpQ3.setFromUnitVectors(currY, wantY);
    const nextWorldQ = _tmpQ4.copy(_tmpQ3).multiply(currWorldQ);
    if (Math.abs(twistRad) > 1e-4) {
      _tmpQ3.setFromAxisAngle(wantY, twistRad);
      nextWorldQ.premultiply(_tmpQ3);
    }
    const invParent = _tmpQ1.invert();
    b.quaternion.copy(invParent).multiply(nextWorldQ);
    b.updateMatrixWorld(true);
  };

  const poseArm = (
    side: -1 | 1,
    upperDir: THREE.Vector3,
    lowerDir: THREE.Vector3,
    upperReach = 1,
    lowerReach = 1,
    fistScale = 1,
  ) => {
    const suf = side < 0 ? 'R' : 'L';
    const uBone = getBone(`UpperArm${suf}`);
    const lBone = getBone(`LowerArm${suf}`);
    const fBone = getBone(`Fist${suf}`);
    if (uBone && Math.abs(upperReach - 1) > 1e-3) uBone.scale.set(1, upperReach, 1);
    if (lBone && Math.abs(lowerReach - 1) > 1e-3) lBone.scale.set(1, lowerReach, 1);
    if (fBone && Math.abs(fistScale - 1) > 1e-3) fBone.scale.setScalar(fistScale);
    aimBoneWorld(`UpperArm${suf}`, upperDir, 0);
    aimBoneWorld(`LowerArm${suf}`, lowerDir, 0);
    aimBoneWorld(`Fist${suf}`, lowerDir, 0);
  };

  const poseLeg = (side: -1 | 1, upperDir: THREE.Vector3, lowerDir: THREE.Vector3) => {
    const suf = side < 0 ? 'R' : 'L';
    aimBoneWorld(`UpperLeg${suf}`, upperDir, 0);
    aimBoneWorld(`LowerLeg${suf}`, lowerDir, 0);
  };

  const animateEars = (t: number, tiltBias: number, intensity: number, bounceMult = 1.0) => {
    const bounce = Math.sin(t * Math.PI * 4 - 0.55) * 0.062 * bounceMult;
    const sideTilt = tiltBias * 0.16 * intensity;
    rotateBoneWorld('Ear1L', 0.05 + bounce * 0.5, 0, -sideTilt - bounce * 0.4);
    rotateBoneWorld('Ear2L', 0.08 + bounce * 0.85, 0, -sideTilt * 0.7 - bounce * 0.55);
    rotateBoneWorld('Ear3L', 0.10 + bounce * 1.1, 0, -sideTilt * 0.5);

    rotateBoneWorld('Ear1R', 0.05 + bounce * 0.5, 0, -sideTilt + bounce * 0.4);
    rotateBoneWorld('Ear2R', 0.08 + bounce * 0.85, 0, -sideTilt * 0.7 + bounce * 0.55);
    rotateBoneWorld('Ear3R', 0.10 + bounce * 1.1, 0, -sideTilt * 0.5);
  };

  // Notice: NEVER dispose modelRoot geometries (they are shared with cached GLB template!)
  const dispose = () => {
    padCylGeo.dispose();
    padRimGeo.dispose();
    floorGeo.dispose();
    padTopMat.dispose();
    padRimMat.dispose();
    floorMat.dispose();
    guideMat.dispose();
    Object.values(matSlots).forEach((m) => m.dispose());
  };

  return {
    root,
    guideMat,
    resetPose,
    getBone,
    getRestPos,
    setBodyOffset,
    setFootOffset,
    setShoulderOffset,
    rotateBoneWorld,
    aimBoneWorld,
    poseArm,
    poseLeg,
    animateEars,
    applyTheme,
    dispose,
  };
}

export { lerp };
