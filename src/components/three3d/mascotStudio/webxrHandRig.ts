import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import {
  deriveMascotPalette,
  type HandColorMode,
  type StudioThemeMode,
} from './mascotMaterials';

const WEBXR_PARENT_MAP: Array<[string, string]> = [
  ['wrist', 'thumb-metacarpal'],
  ['thumb-metacarpal', 'thumb-phalanx-proximal'],
  ['thumb-phalanx-proximal', 'thumb-phalanx-distal'],
  ['thumb-phalanx-distal', 'thumb-tip'],

  ['wrist', 'index-finger-metacarpal'],
  ['index-finger-metacarpal', 'index-finger-phalanx-proximal'],
  ['index-finger-phalanx-proximal', 'index-finger-phalanx-intermediate'],
  ['index-finger-phalanx-intermediate', 'index-finger-phalanx-distal'],
  ['index-finger-phalanx-distal', 'index-finger-tip'],

  ['wrist', 'middle-finger-metacarpal'],
  ['middle-finger-metacarpal', 'middle-finger-phalanx-proximal'],
  ['middle-finger-phalanx-proximal', 'middle-finger-phalanx-intermediate'],
  ['middle-finger-phalanx-intermediate', 'middle-finger-phalanx-distal'],
  ['middle-finger-phalanx-distal', 'middle-finger-tip'],

  ['wrist', 'ring-finger-metacarpal'],
  ['ring-finger-metacarpal', 'ring-finger-phalanx-proximal'],
  ['ring-finger-phalanx-proximal', 'ring-finger-phalanx-intermediate'],
  ['ring-finger-phalanx-intermediate', 'ring-finger-phalanx-distal'],
  ['ring-finger-phalanx-distal', 'ring-finger-tip'],

  ['wrist', 'pinky-finger-metacarpal'],
  ['pinky-finger-metacarpal', 'pinky-finger-phalanx-proximal'],
  ['pinky-finger-phalanx-proximal', 'pinky-finger-phalanx-intermediate'],
  ['pinky-finger-phalanx-intermediate', 'pinky-finger-phalanx-distal'],
  ['pinky-finger-phalanx-distal', 'pinky-finger-tip'],
];

const _qTmp = new THREE.Quaternion();
const _eulerTmp = new THREE.Euler();

export interface WebXRHandRigOptions {
  handedness?: 'right' | 'left';
  includeForearm?: boolean;
  includeFloor?: boolean;
  enableShadows?: boolean;
}

export interface WebXRHandRig {
  root: THREE.Group;
  spinGroup: THREE.Group;
  wristPivot: THREE.Group;
  floorDisc: THREE.Mesh;
  guideMat: THREE.MeshStandardMaterial;
  propsMat: THREE.MeshStandardMaterial;
  resetJoints: () => void;
  setJointDelta: (name: string, curlX: number, splayY?: number, rollZ?: number) => void;
  setFist: () => void;
  setFlatOpen: (splayMult?: number, baseCurl?: number) => void;
  setSixGesture: (breathMicro?: number) => void;
  setEightGesture: (thumbCurl?: number, thumbSplay?: number, thumbRoll?: number) => void;
  applyTheme: (accentHex: string, mode: StudioThemeMode, handColorMode: HandColorMode) => void;
  dispose: () => void;
}

/**
 * Instantiates a GPU-buffer-sharing clone of the MIT W3C WebXR `generic-hand` GLB
 * (25 named finger joints, zero seams), automatically reparents joints into an
 * anatomical hierarchy, seals the wrist inside a rounded plush sleeve cuff synced to
 * the Quaternius mascot palette, and exposes expressive 5-finger pose helpers.
 */
export function createWebXRHandRig(
  template: THREE.Group,
  accentHex: string,
  mode: StudioThemeMode,
  handColorMode: HandColorMode,
  opts: WebXRHandRigOptions = {},
): WebXRHandRig {
  const handedness = opts.handedness || 'right';
  const includeForearm = opts.includeForearm !== false;
  const includeFloor = opts.includeFloor !== false;
  const enableShadows = opts.enableShadows !== false;
  const isLeft = handedness === 'left';

  const root = new THREE.Group();
  root.name = isLeft ? 'WebXRHandRigLeft' : 'WebXRHandRigRight';

  const spinGroup = new THREE.Group();
  const wristPivot = new THREE.Group();
  const uprightGroup = new THREE.Group();

  root.add(spinGroup);
  spinGroup.add(wristPivot);
  wristPivot.add(uprightGroup);

  const gltfScene = cloneSkinned(template) as THREE.Group;
  uprightGroup.add(gltfScene);

  // 1. Collect ONLY real THREE.Bone joints (NEVER capture Scene/Armature/Mesh!)
  const joints: Record<string, THREE.Bone> = {};
  gltfScene.updateMatrixWorld(true);
  gltfScene.traverse((obj) => {
    if ((obj as THREE.Bone).isBone && obj.name) {
      joints[obj.name] = obj as THREE.Bone;
    }
  });

  // Reparent flat WebXR joints into true anatomical hierarchy while preserving exact bind pose
  for (const [parentName, childName] of WEBXR_PARENT_MAP) {
    const p = joints[parentName];
    const c = joints[childName];
    if (p && c && c.parent !== p) {
      p.attach(c);
    }
  }
  gltfScene.updateMatrixWorld(true);

  const restQuats: Record<string, THREE.Quaternion> = {};
  for (const [name, joint] of Object.entries(joints)) {
    restQuats[name] = joint.quaternion.clone();
  }

  // 2. Seamless matte vinyl-clay materials
  const handMat = new THREE.MeshStandardMaterial({
    color: 0xffe2cc,
    roughness: 0.56,
    metalness: 0.02,
    side: THREE.FrontSide,
  });
  const cuffMat = new THREE.MeshStandardMaterial({
    color: 0xf27d8c,
    roughness: 0.56,
    metalness: 0.02,
  });
  const guideMat = new THREE.MeshStandardMaterial({
    color: 0xff8a98,
    emissive: 0xff8a98,
    emissiveIntensity: 0.34,
    roughness: 0.32,
    metalness: 0.04,
    transparent: true,
    opacity: 0.88,
  });
  const propsMat = new THREE.MeshStandardMaterial({
    color: 0x262d3f,
    roughness: 0.68,
    metalness: 0.03,
    transparent: true,
    opacity: 0.88,
  });
  const floorMat = new THREE.MeshStandardMaterial({
    color: 0x090c14,
    roughness: 0.94,
    metalness: 0,
    transparent: true,
    opacity: 0.38,
  });

  gltfScene.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.isMesh) {
      mesh.material = handMat;
      mesh.castShadow = enableShadows;
      mesh.receiveShadow = enableShadows;
      mesh.frustumCulled = false;
    }
  });

  // 3. Orient hand upright with palm facing +Z, fingers UP (+Y)
  // Right hand: thumb at +X, pinky at -X; Left hand: thumb at -X, pinky at +X
  gltfScene.rotation.set(0, 0, Math.PI);
  uprightGroup.rotation.y = isLeft ? Math.PI / 2 : -Math.PI / 2;
  const SCALE = 10.6;
  uprightGroup.scale.set(SCALE * 1.05, SCALE * 0.94, SCALE * 1.06);

  root.updateMatrixWorld(true);
  if (joints.wrist) {
    const wristWorld = new THREE.Vector3();
    joints.wrist.getWorldPosition(wristWorld);
    uprightGroup.position.sub(wristWorld);
    root.updateMatrixWorld(true);
  }

  // 4. Rounded wrist cap & optional plush sleeve cuff synced to mascot primary color
  const localGeos: THREE.BufferGeometry[] = [];
  const wristCapGeo = new THREE.SphereGeometry(0.255, 24, 18);
  localGeos.push(wristCapGeo);
  const wristCap = new THREE.Mesh(wristCapGeo, handMat);
  wristCap.scale.set(1.02, 0.74, 0.72);
  wristCap.position.set(0, -0.09, -0.01);
  wristCap.castShadow = enableShadows;
  wristPivot.add(wristCap);

  if (includeForearm) {
    const cuffRingGeo = new THREE.TorusGeometry(0.285, 0.072, 16, 32);
    const cuffSleeveGeo = new THREE.CylinderGeometry(0.295, 0.34, 0.58, 28);
    const sleeveBotGeo = new THREE.SphereGeometry(0.34, 24, 14, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2);
    localGeos.push(cuffRingGeo, cuffSleeveGeo, sleeveBotGeo);

    const cuffRing = new THREE.Mesh(cuffRingGeo, cuffMat);
    cuffRing.rotation.x = Math.PI / 2;
    cuffRing.scale.set(1.06, 0.80, 1.0);
    cuffRing.position.set(0, -0.19, -0.01);
    cuffRing.castShadow = enableShadows;

    const cuffSleeve = new THREE.Mesh(cuffSleeveGeo, cuffMat);
    cuffSleeve.scale.set(1.05, 1.0, 0.80);
    cuffSleeve.position.set(0, -0.49, -0.01);
    cuffSleeve.castShadow = enableShadows;

    const sleeveBot = new THREE.Mesh(sleeveBotGeo, cuffMat);
    sleeveBot.scale.set(1.05, 0.34, 0.80);
    sleeveBot.position.set(0, -0.78, -0.01);

    spinGroup.add(cuffRing, cuffSleeve, sleeveBot);
  }

  const floorGeo = new THREE.CircleGeometry(1.38, 40);
  localGeos.push(floorGeo);
  const floorDisc = new THREE.Mesh(floorGeo, floorMat);
  floorDisc.rotation.x = -Math.PI / 2;
  floorDisc.position.set(0, -1.04, 0);
  floorDisc.visible = includeFloor;
  root.add(floorDisc);

  const applyTheme = (hex: string, mMode: StudioThemeMode, hMode: HandColorMode) => {
    const pal = deriveMascotPalette(hex);
    cuffMat.color.set(pal.main);
    guideMat.color.set(pal.guide);
    guideMat.emissive.set(pal.guide);
    handMat.color.set(hMode === 'theme' ? pal.handSoft : pal.mainLight);

    if (mMode === 'light') {
      propsMat.color.set('#E6E1D8');
      floorMat.color.set('#9A948A');
      floorMat.opacity = 0.18;
    } else {
      propsMat.color.set('#262D3F');
      floorMat.color.set('#090C14');
      floorMat.opacity = 0.40;
    }
  };
  applyTheme(accentHex, mode, handColorMode);

  const resetJoints = () => {
    for (const [name, q] of Object.entries(restQuats)) {
      joints[name].quaternion.copy(q);
    }
  };

  // Positive curlX bends finger cleanly toward the palm on BOTH right & left hands!
  const setJointDelta = (name: string, curlX: number, splayY = 0, rollZ = 0) => {
    const j = joints[name];
    if (!j || !restQuats[name]) return;
    const mirror = isLeft ? -1 : 1;
    _eulerTmp.set(-curlX, splayY * mirror, rollZ * mirror, 'XYZ');
    _qTmp.setFromEuler(_eulerTmp);
    j.quaternion.copy(restQuats[name]).multiply(_qTmp);
  };

  const setFist = () => {
    resetJoints();
    setJointDelta('index-finger-metacarpal', 0.08, 0.02, 0);
    setJointDelta('index-finger-phalanx-proximal', 1.48, 0.02, 0);
    setJointDelta('index-finger-phalanx-intermediate', 1.54, 0, 0);
    setJointDelta('index-finger-phalanx-distal', 0.88, 0, 0);

    setJointDelta('middle-finger-metacarpal', 0.08, 0, 0);
    setJointDelta('middle-finger-phalanx-proximal', 1.52, 0, 0);
    setJointDelta('middle-finger-phalanx-intermediate', 1.56, 0, 0);
    setJointDelta('middle-finger-phalanx-distal', 0.90, 0, 0);

    setJointDelta('ring-finger-metacarpal', 0.09, -0.02, 0);
    setJointDelta('ring-finger-phalanx-proximal', 1.48, -0.02, 0);
    setJointDelta('ring-finger-phalanx-intermediate', 1.52, 0, 0);
    setJointDelta('ring-finger-phalanx-distal', 0.88, 0, 0);

    setJointDelta('pinky-finger-metacarpal', 0.10, -0.04, 0);
    setJointDelta('pinky-finger-phalanx-proximal', 1.42, -0.04, 0);
    setJointDelta('pinky-finger-phalanx-intermediate', 1.46, 0, 0);
    setJointDelta('pinky-finger-phalanx-distal', 0.82, 0, 0);

    // Thumb wraps cleanly and tightly across curled fingers
    setJointDelta('thumb-metacarpal', 0.78, 0.48, -0.32);
    setJointDelta('thumb-phalanx-proximal', 0.68, 0.12, 0);
    setJointDelta('thumb-phalanx-distal', 0.74, 0, 0);
  };

  const setFlatOpen = (splayMult = 1.0, baseCurl = 0.0) => {
    resetJoints();
    setJointDelta('thumb-metacarpal', -0.04 + baseCurl * 0.4, -0.14 * splayMult, 0.04);
    setJointDelta('thumb-phalanx-proximal', -0.04 + baseCurl * 0.3, 0, 0);
    setJointDelta('thumb-phalanx-distal', -0.02, 0, 0);

    setJointDelta('index-finger-phalanx-proximal', baseCurl, -0.14 * splayMult, 0);
    setJointDelta('index-finger-phalanx-intermediate', 0.02, 0, 0);
    setJointDelta('index-finger-phalanx-distal', 0.01, 0, 0);

    setJointDelta('middle-finger-phalanx-proximal', baseCurl, -0.02 * splayMult, 0);
    setJointDelta('middle-finger-phalanx-intermediate', 0.02, 0, 0);
    setJointDelta('middle-finger-phalanx-distal', 0.01, 0, 0);

    setJointDelta('ring-finger-phalanx-proximal', baseCurl, 0.10 * splayMult, 0);
    setJointDelta('ring-finger-phalanx-intermediate', 0.02, 0, 0);
    setJointDelta('ring-finger-phalanx-distal', 0.01, 0, 0);

    setJointDelta('pinky-finger-phalanx-proximal', baseCurl, 0.22 * splayMult, 0);
    setJointDelta('pinky-finger-phalanx-intermediate', 0.02, 0, 0);
    setJointDelta('pinky-finger-phalanx-distal', 0.01, 0, 0);
  };

  const setSixGesture = (breathMicro = 0) => {
    resetJoints();
    setJointDelta('thumb-metacarpal', -0.14 - breathMicro * 0.025, -0.26, 0.10);
    setJointDelta('thumb-phalanx-proximal', -0.12, -0.06, 0.02);
    setJointDelta('thumb-phalanx-distal', -0.08, 0, 0);

    setJointDelta('index-finger-metacarpal', 0.06, 0.02, 0);
    setJointDelta('index-finger-phalanx-proximal', 1.46, 0.03, 0);
    setJointDelta('index-finger-phalanx-intermediate', 1.54, 0, 0);
    setJointDelta('index-finger-phalanx-distal', 0.88, 0, 0);

    setJointDelta('middle-finger-metacarpal', 0.06, 0, 0);
    setJointDelta('middle-finger-phalanx-proximal', 1.50, 0, 0);
    setJointDelta('middle-finger-phalanx-intermediate', 1.56, 0, 0);
    setJointDelta('middle-finger-phalanx-distal', 0.90, 0, 0);

    setJointDelta('ring-finger-metacarpal', 0.08, -0.02, 0);
    setJointDelta('ring-finger-phalanx-proximal', 1.46, -0.03, 0);
    setJointDelta('ring-finger-phalanx-intermediate', 1.52, 0, 0);
    setJointDelta('ring-finger-phalanx-distal', 0.88, 0, 0);

    setJointDelta('pinky-finger-metacarpal', -0.04, 0.10, 0);
    setJointDelta('pinky-finger-phalanx-proximal', -0.08 - breathMicro * 0.025, 0.24, 0.04);
    setJointDelta('pinky-finger-phalanx-intermediate', -0.04, 0, 0);
    setJointDelta('pinky-finger-phalanx-distal', -0.02, 0, 0);
  };

  const setEightGesture = (thumbCurl = -0.16, thumbSplay = -0.34, thumbRoll = 0.08) => {
    resetJoints();
    // Index finger straight & tall
    setJointDelta('index-finger-metacarpal', -0.02, -0.04, 0);
    setJointDelta('index-finger-phalanx-proximal', -0.06, -0.04, 0);
    setJointDelta('index-finger-phalanx-intermediate', -0.02, 0, 0);
    setJointDelta('index-finger-phalanx-distal', -0.02, 0, 0);

    // Middle, ring, pinky cleanly curled into palm
    setJointDelta('middle-finger-metacarpal', 0.08, 0, 0);
    setJointDelta('middle-finger-phalanx-proximal', 1.50, 0, 0);
    setJointDelta('middle-finger-phalanx-intermediate', 1.56, 0, 0);
    setJointDelta('middle-finger-phalanx-distal', 0.90, 0, 0);

    setJointDelta('ring-finger-metacarpal', 0.08, -0.02, 0);
    setJointDelta('ring-finger-phalanx-proximal', 1.48, -0.02, 0);
    setJointDelta('ring-finger-phalanx-intermediate', 1.54, 0, 0);
    setJointDelta('ring-finger-phalanx-distal', 0.88, 0, 0);

    setJointDelta('pinky-finger-metacarpal', 0.10, -0.04, 0);
    setJointDelta('pinky-finger-phalanx-proximal', 1.42, -0.04, 0);
    setJointDelta('pinky-finger-phalanx-intermediate', 1.48, 0, 0);
    setJointDelta('pinky-finger-phalanx-distal', 0.84, 0, 0);

    // Thumb stretched out cleanly forming crisp Chinese "8" web space
    setJointDelta('thumb-metacarpal', thumbCurl, thumbSplay, thumbRoll);
    setJointDelta('thumb-phalanx-proximal', -0.10, -0.04, 0);
    setJointDelta('thumb-phalanx-distal', -0.06, 0, 0);
  };

  // NEVER dispose gltfScene geometries (shared with cached GLB template!)
  const dispose = () => {
    localGeos.forEach((g) => g.dispose());
    handMat.dispose();
    cuffMat.dispose();
    guideMat.dispose();
    propsMat.dispose();
    floorMat.dispose();
  };

  return {
    root,
    spinGroup,
    wristPivot,
    floorDisc,
    guideMat,
    propsMat,
    resetJoints,
    setJointDelta,
    setFist,
    setFlatOpen,
    setSixGesture,
    setEightGesture,
    applyTheme,
    dispose,
  };
}
