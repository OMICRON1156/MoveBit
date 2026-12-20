import * as THREE from 'three';
import {
  createA1AcrylicMaterials,
  DEFAULT_ACRYLIC_CONC,
  enableAcrylicShadows,
  type A1AcrylicMaterials,
  type AcrylicPartConc,
  type AcrylicThemeMode,
} from './acrylicMaterials';

const DISC_H = 0.044;
const R_FOOT = 0.100;
const L_FOOT_SHAFT = 0.34;
const R_LEG = 0.106;
const L_LEG_SHAFT = 0.62;

interface SharedFootGeometries {
  floorDisc: THREE.CylinderGeometry;
  floor: THREE.PlaneGeometry;
  foot: THREE.CapsuleGeometry;
  leg: THREE.CapsuleGeometry;
}

let sharedFootGeos: SharedFootGeometries | null = null;

function getSharedFootGeometries(): SharedFootGeometries {
  if (!sharedFootGeos) {
    sharedFootGeos = {
      floorDisc: new THREE.CylinderGeometry(0.68, 0.68, DISC_H, 36),
      floor: new THREE.PlaneGeometry(6.2, 6.2),
      foot: new THREE.CapsuleGeometry(R_FOOT, L_FOOT_SHAFT, 10, 22),
      leg: new THREE.CapsuleGeometry(R_LEG, L_LEG_SHAFT, 10, 22),
    };
  }
  return sharedFootGeos;
}

export function disposeSharedFootGeometries(): void {
  if (!sharedFootGeos) return;
  Object.values(sharedFootGeos).forEach((g) => g.dispose());
  sharedFootGeos = null;
}

export interface A1AcrylicFootRig {
  root: THREE.Group;
  legs: Array<{ toePivot: THREE.Group; anklePivot: THREE.Group }>;
  floor: THREE.Mesh;
  mats: A1AcrylicMaterials;
  applyTheme: (accentHex: string, mode: AcrylicThemeMode, conc: AcrylicPartConc) => void;
  dispose: () => void;
}

/**
 * Approved A1 Abstract Pure-Color Capsule Foot & Lower-Leg Close-Up for `calf_raise`:
 * - Strictly 4 pure single-tone frosted capsules (2 vertical legs + 2 horizontal L-feet)
 * - Zero white forefoot cap, zero sculpted arch/toes
 */
export function createA1AcrylicFootRig(
  accentHex: string,
  mode: AcrylicThemeMode,
  conc: AcrylicPartConc = DEFAULT_ACRYLIC_CONC,
  sharedMats?: A1AcrylicMaterials,
): A1AcrylicFootRig {
  const ownsMats = !sharedMats;
  const mats = sharedMats || createA1AcrylicMaterials(accentHex, mode, conc);
  const geos = getSharedFootGeometries();

  const root = new THREE.Group();

  const floorDisc = new THREE.Mesh(geos.floorDisc, mats.props);
  floorDisc.position.set(0, -DISC_H * 0.5, 0.04);
  floorDisc.renderOrder = 1;
  root.add(floorDisc);

  const floor = new THREE.Mesh(geos.floor, mats.shadow);
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, 0.002, 0);
  floor.receiveShadow = true;
  root.add(floor);

  const legs: Array<{ toePivot: THREE.Group; anklePivot: THREE.Group }> = [];

  for (const side of [-1, 1] as const) {
    const toePivot = new THREE.Group();
    toePivot.position.set(0.20 * side, R_FOOT, 0.22);
    root.add(toePivot);

    const footMesh = new THREE.Mesh(geos.foot, mats.footSolid);
    footMesh.rotation.x = Math.PI / 2;
    footMesh.position.set(0, 0, -L_FOOT_SHAFT * 0.5);
    footMesh.renderOrder = 3;
    toePivot.add(footMesh);

    const anklePivot = new THREE.Group();
    anklePivot.position.set(0, 0, -L_FOOT_SHAFT);
    toePivot.add(anklePivot);

    const legMesh = new THREE.Mesh(geos.leg, mats.footSolid);
    legMesh.position.set(0, L_LEG_SHAFT * 0.5, 0);
    legMesh.renderOrder = 3;
    anklePivot.add(legMesh);

    legs.push({ toePivot, anklePivot });
  }

  enableAcrylicShadows(root);

  return {
    root,
    legs,
    floor,
    mats,
    applyTheme(hex, m, c) {
      if (ownsMats) mats.applyTheme(hex, m, c);
    },
    dispose() {
      if (ownsMats) mats.dispose();
    },
  };
}
