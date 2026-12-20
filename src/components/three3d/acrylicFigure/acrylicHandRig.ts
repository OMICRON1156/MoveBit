import * as THREE from 'three';
import {
  createA1AcrylicMaterials,
  DEFAULT_ACRYLIC_CONC,
  enableAcrylicShadows,
  type A1AcrylicMaterials,
  type AcrylicPartConc,
  type AcrylicThemeMode,
} from './acrylicMaterials';

export interface A1FingerRig {
  base: THREE.Group;
  pip: THREE.Group;
  dip?: THREE.Group;
  baseRotZ: number;
}

export interface A1AcrylicHandRig {
  root: THREE.Group;
  forearmGroup: THREE.Group;
  wristGroup: THREE.Group;
  palmGroup: THREE.Group;
  thumb: A1FingerRig;
  index: A1FingerRig;
  middle: A1FingerRig;
  ring: A1FingerRig;
  pinky: A1FingerRig;
  floor: THREE.Mesh;
  mats: A1AcrylicMaterials;
  setFingerPose: (
    finger: A1FingerRig,
    mcpX: number,
    pipX: number,
    dipX: number,
    splayZ?: number,
  ) => void;
  setThumbPose: (cmcX: number, cmcY: number, cmcZ: number, ipX?: number) => void;
  applyTheme: (accentHex: string, mode: AcrylicThemeMode, conc: AcrylicPartConc) => void;
  dispose: () => void;
}

export interface A1HandRigOptions {
  includeForearm?: boolean;
  includeFloor?: boolean;
  handedness?: 1 | -1;
  sharedMats?: A1AcrylicMaterials;
}

interface FingerGeoSpec {
  s1: THREE.CapsuleGeometry;
  s2: THREE.CapsuleGeometry;
  s3?: THREE.CapsuleGeometry;
}

interface SharedHandGeometries {
  forearm: THREE.CapsuleGeometry;
  palm: THREE.BufferGeometry;
  floor: THREE.PlaneGeometry;
  fingers: Record<'thumb' | 'index' | 'middle' | 'ring' | 'pinky', FingerGeoSpec>;
}

let sharedHandGeos: SharedHandGeometries | null = null;

function createAbstractPalmGeo(): THREE.BufferGeometry {
  const s = new THREE.Shape();
  s.moveTo(-0.20, 0.04);
  s.bezierCurveTo(-0.34, 0.12, -0.37, 0.42, -0.34, 0.64);
  s.bezierCurveTo(-0.31, 0.76, -0.14, 0.80, 0.02, 0.80);
  s.bezierCurveTo(0.20, 0.80, 0.34, 0.74, 0.36, 0.58);
  s.bezierCurveTo(0.38, 0.38, 0.33, 0.12, 0.21, 0.04);
  s.bezierCurveTo(0.11, -0.02, -0.11, -0.02, -0.20, 0.04);

  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 0.14,
    bevelEnabled: true,
    bevelThickness: 0.10,
    bevelSize: 0.06,
    bevelSegments: 5,
    curveSegments: 14,
  });
  geo.translate(0, 0, -0.07);
  geo.computeVertexNormals();
  return geo;
}

function makeFingerGeos(l1: number, l2: number, l3: number, r: number, isThumb: boolean): FingerGeoSpec {
  return {
    s1: new THREE.CapsuleGeometry(r, l1, 7, 16),
    s2: new THREE.CapsuleGeometry(r * 0.96, l2, 7, 16),
    s3: isThumb ? undefined : new THREE.CapsuleGeometry(r * 0.92, l3, 7, 16),
  };
}

function getSharedHandGeometries(): SharedHandGeometries {
  if (!sharedHandGeos) {
    sharedHandGeos = {
      forearm: new THREE.CapsuleGeometry(0.195, 0.82, 10, 24),
      palm: createAbstractPalmGeo(),
      floor: new THREE.PlaneGeometry(6.2, 6.2),
      fingers: {
        thumb: makeFingerGeos(0.23, 0.21, 0, 0.088, true),
        index: makeFingerGeos(0.26, 0.18, 0.14, 0.075, false),
        middle: makeFingerGeos(0.30, 0.20, 0.15, 0.078, false),
        ring: makeFingerGeos(0.27, 0.18, 0.14, 0.074, false),
        pinky: makeFingerGeos(0.21, 0.15, 0.12, 0.066, false),
      },
    };
  }
  return sharedHandGeos;
}

export function disposeSharedHandGeometries(): void {
  if (!sharedHandGeos) return;
  sharedHandGeos.forearm.dispose();
  sharedHandGeos.palm.dispose();
  sharedHandGeos.floor.dispose();
  for (const f of Object.values(sharedHandGeos.fingers)) {
    f.s1.dispose();
    f.s2.dispose();
    f.s3?.dispose();
  }
  sharedHandGeos = null;
}

/**
 * Approved A1 Abstract Minimalist Frosted Acrylic Hand:
 * - Shares one set of geometries & pool-level materials across all 7 hand scenes
 * - Smooth featureless natural-proportion palm pebble + 5 pure capsule fingers
 */
export function createA1AcrylicHandRig(
  accentHex: string,
  mode: AcrylicThemeMode,
  conc: AcrylicPartConc = DEFAULT_ACRYLIC_CONC,
  options: A1HandRigOptions = {},
): A1AcrylicHandRig {
  const { includeForearm = true, includeFloor = true, handedness = 1, sharedMats } = options;
  const ownsMats = !sharedMats;
  const mats = sharedMats || createA1AcrylicMaterials(accentHex, mode, conc);
  const geos = getSharedHandGeometries();

  const root = new THREE.Group();
  const forearmGroup = new THREE.Group();
  if (handedness === -1) forearmGroup.scale.x = -1;
  root.add(forearmGroup);

  if (includeForearm) {
    const forearm = new THREE.Mesh(geos.forearm, mats.torso);
    forearm.scale.set(1.0, 1.0, 0.84);
    forearm.position.set(0, -0.44, 0);
    forearm.renderOrder = 2;
    forearmGroup.add(forearm);
  }

  const wristGroup = new THREE.Group();
  forearmGroup.add(wristGroup);

  const palmGroup = new THREE.Group();
  wristGroup.add(palmGroup);

  const palmMesh = new THREE.Mesh(geos.palm, mats.torso);
  palmMesh.renderOrder = 2;
  palmGroup.add(palmMesh);

  const buildFinger = (
    key: keyof SharedHandGeometries['fingers'],
    pos: [number, number, number],
    defaultRotZ: number,
    l1: number,
    l2: number,
    l3: number,
  ): A1FingerRig => {
    const fg = geos.fingers[key];
    const base = new THREE.Group();
    base.position.set(...pos);
    base.rotation.order = 'ZYX';
    base.rotation.z = defaultRotZ;
    palmGroup.add(base);

    const s1 = new THREE.Mesh(fg.s1, mats.limbs);
    s1.position.set(0, l1 * 0.5, 0);
    s1.renderOrder = 4;
    base.add(s1);

    const pip = new THREE.Group();
    pip.position.set(0, l1, 0);
    base.add(pip);

    const s2 = new THREE.Mesh(fg.s2, mats.limbs);
    s2.position.set(0, l2 * 0.5, 0);
    s2.renderOrder = 4;
    pip.add(s2);

    let dip: THREE.Group | undefined;
    if (fg.s3) {
      dip = new THREE.Group();
      dip.position.set(0, l2, 0);
      pip.add(dip);

      const s3 = new THREE.Mesh(fg.s3, mats.limbs);
      s3.position.set(0, l3 * 0.5, 0);
      s3.renderOrder = 4;
      dip.add(s3);
    }

    return { base, pip, dip, baseRotZ: defaultRotZ };
  };

  const thumb = buildFinger('thumb', [0.33, 0.25, 0.04], -0.74, 0.23, 0.21, 0);
  const index = buildFinger('index', [0.26, 0.77, 0.0], -0.10, 0.26, 0.18, 0.14);
  const middle = buildFinger('middle', [0.08, 0.81, 0.0], -0.02, 0.30, 0.20, 0.15);
  const ring = buildFinger('ring', [-0.11, 0.78, 0.0], 0.06, 0.27, 0.18, 0.14);
  const pinky = buildFinger('pinky', [-0.29, 0.71, 0.0], 0.16, 0.21, 0.15, 0.12);

  const floor = new THREE.Mesh(geos.floor, mats.shadow);
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, -1.06, 0);
  floor.receiveShadow = true;
  floor.visible = includeFloor;
  root.add(floor);

  enableAcrylicShadows(root);

  return {
    root,
    forearmGroup,
    wristGroup,
    palmGroup,
    thumb,
    index,
    middle,
    ring,
    pinky,
    floor,
    mats,
    setFingerPose(finger, mcpX, pipX, dipX, splayZ = finger.baseRotZ) {
      finger.base.rotation.set(mcpX, 0, splayZ);
      finger.pip.rotation.set(pipX, 0, 0);
      if (finger.dip) finger.dip.rotation.set(dipX, 0, 0);
    },
    setThumbPose(cmcX, cmcY, cmcZ, ipX = 0.04) {
      thumb.base.rotation.set(cmcX, cmcY, cmcZ);
      thumb.pip.rotation.set(ipX, 0, 0);
    },
    applyTheme(hex, m, c) {
      if (ownsMats) mats.applyTheme(hex, m, c);
    },
    dispose() {
      if (ownsMats) mats.dispose();
    },
  };
}
