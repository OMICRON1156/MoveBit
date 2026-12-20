import type * as THREE from 'three';
import {
  setupAcrylicStudioLights,
  type A1AcrylicMaterials,
  type AcrylicPartConc,
  type AcrylicSceneHandle,
  type AcrylicThemeMode,
} from './acrylicMaterials';
import { createAcrylicBodyExerciseScene } from './acrylicBodyChoreography';
import { createAcrylicHandExerciseScene, HAND_CHOREOGRAPHIES } from './acrylicHandChoreography';
import { createAcrylicFootExerciseScene, isFoot3DExercise } from './acrylicFootChoreography';

export function isHand3DExercise(exerciseId: string): boolean {
  return exerciseId in HAND_CHOREOGRAPHIES;
}

/**
 * Unified A1 Minimalist Frosted Acrylic 3D Scene Factory for ALL 31 MoveBit exercises:
 * - 7 wrist & hand exercises -> A1 Abstract Minimalist Hand Close-Up
 * - 1 calf-raise / tiptoe exercise -> A1 Abstract Pure-Color Foot Close-Up
 * - 23 full-body seated & standing exercises -> A1 Pure-Capsule Minimalist Human
 */
export function createAcrylicExerciseScene(
  exerciseId: string,
  envTexture: THREE.Texture,
  accentHex: string,
  mode: AcrylicThemeMode,
  conc: AcrylicPartConc,
  enableShadows = true,
  sharedMats?: A1AcrylicMaterials,
): AcrylicSceneHandle {
  const setupLights = (scene: THREE.Scene, m: AcrylicThemeMode) => setupAcrylicStudioLights(scene, m, enableShadows);
  if (isHand3DExercise(exerciseId)) {
    return createAcrylicHandExerciseScene(exerciseId, envTexture, accentHex, mode, conc, setupLights, sharedMats);
  }
  if (isFoot3DExercise(exerciseId)) {
    return createAcrylicFootExerciseScene(exerciseId, envTexture, accentHex, mode, conc, setupLights, sharedMats);
  }
  return createAcrylicBodyExerciseScene(exerciseId, envTexture, accentHex, mode, conc, setupLights, sharedMats);
}
