import * as THREE from 'three';
import {
  createOrbitSceneHandle,
  pulse,
  type A1AcrylicMaterials,
  type AcrylicLightsController,
  type AcrylicOrbit,
  type AcrylicPartConc,
  type AcrylicSceneHandle,
  type AcrylicThemeMode,
} from './acrylicMaterials';
import { createA1AcrylicFootRig } from './acrylicFootRig';

export const FOOT_CHOREOGRAPHIES = {
  calf_raise: {
    cycleSec: 2.8,
    defaultOrbit: { yaw: 1.06, pitch: 0.18, dist: 3.05, targetX: 0, targetY: 0.36, targetZ: 0.02 } as AcrylicOrbit,
  },
} as const;

export function isFoot3DExercise(exerciseId: string): boolean {
  return exerciseId in FOOT_CHOREOGRAPHIES;
}

export function createAcrylicFootExerciseScene(
  exerciseId: string,
  envTexture: THREE.Texture,
  accentHex: string,
  mode: AcrylicThemeMode,
  conc: AcrylicPartConc,
  setupLightsFn: (scene: THREE.Scene, m: AcrylicThemeMode) => AcrylicLightsController,
  sharedMats?: A1AcrylicMaterials,
): AcrylicSceneHandle {
  const spec =
    FOOT_CHOREOGRAPHIES[exerciseId as keyof typeof FOOT_CHOREOGRAPHIES] ||
    FOOT_CHOREOGRAPHIES.calf_raise;

  const scene = new THREE.Scene();
  scene.environment = envTexture;
  const lights = setupLightsFn(scene, mode);

  const footRig = createA1AcrylicFootRig(accentHex, mode, conc, sharedMats);
  scene.add(footRig.root);

  const guideGroup = new THREE.Group();
  const stemGeo = new THREE.CapsuleGeometry(0.011, 0.16, 8, 12);
  const coneGeo = new THREE.ConeGeometry(0.034, 0.084, 12);
  const stem = new THREE.Mesh(stemGeo, footRig.mats.guideLine);
  stem.position.set(0, 0.16, -0.34);
  const arrow = new THREE.Mesh(coneGeo, footRig.mats.guideLine);
  arrow.position.set(0, 0.27, -0.34);
  guideGroup.add(stem, arrow);
  footRig.root.add(guideGroup);

  return createOrbitSceneHandle({
    scene,
    fov: 32,
    defaultOrbit: spec.defaultOrbit,
    cycleSec: spec.cycleSec,
    initialPhase: 0.48,
    onPhase(t, showGuides) {
      const raise = pulse(t, 0.08, 0.36, 0.62, 0.88);
      const tiltRad = raise * 0.72;
      for (const l of footRig.legs) {
        l.toePivot.rotation.x = tiltRad;
        l.anklePivot.rotation.x = -tiltRad;
      }
      guideGroup.visible = showGuides && raise > 0.15;
      guideGroup.position.y = raise * 0.10;
    },
    onApplyTheme(hex, m, c) {
      footRig.applyTheme(hex, m, c);
      lights.update(m);
    },
    onDispose() {
      stemGeo.dispose();
      coneGeo.dispose();
      footRig.dispose();
      lights.dispose();
    },
  });
}
