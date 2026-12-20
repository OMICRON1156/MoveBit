import { FilesetResolver } from '@mediapipe/tasks-vision';

type VisionFileset = Awaited<ReturnType<typeof FilesetResolver.forVisionTasks>>;

let cachedWasmUrl = '';
let cachedFileset: Promise<VisionFileset> | null = null;

/**
 * Shares a single MediaPipe WASM FilesetResolver across Pose & Hand landmarkers
 * inside the workout overlay so WASM metadata is never loaded twice.
 */
export function getSharedVisionFileset(wasmUrl: string): Promise<VisionFileset> {
  if (cachedFileset && cachedWasmUrl === wasmUrl) {
    return cachedFileset;
  }
  cachedWasmUrl = wasmUrl;
  cachedFileset = FilesetResolver.forVisionTasks(wasmUrl).catch((err) => {
    cachedFileset = null;
    cachedWasmUrl = '';
    throw err;
  });
  return cachedFileset;
}

export function clearSharedVisionFileset(): void {
  cachedFileset = null;
  cachedWasmUrl = '';
}
