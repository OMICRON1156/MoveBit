import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import mascotGlbUrl from '../../../assets/3d/quaternius_mascot.glb?url';
import handRightGlbUrl from '../../../assets/3d/webxr_hand_r.glb?url';
import handLeftGlbUrl from '../../../assets/3d/webxr_hand_l.glb?url';

export type StudioThemeMode = 'dark' | 'light';
export type HandColorMode = 'apricot' | 'theme';

export interface StudioOrbit {
  yaw: number;
  pitch: number;
  dist: number;
  targetX: number;
  targetY: number;
  targetZ: number;
}

export interface StudioLightsController {
  update: (mode: StudioThemeMode) => void;
  dispose: () => void;
}

export interface StudioSceneHandle {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  orbit: StudioOrbit;
  cycleSec: number;
  setPhase: (t: number) => void;
  setShowGuides: (visible: boolean) => void;
  applyTheme: (accentHex: string, mode: StudioThemeMode, handColorMode: HandColorMode) => void;
  updateCamera: (aspect: number) => void;
  resetOrbit: () => void;
  dispose: () => void;
}

export interface DerivedMascotPalette {
  main: string;
  mainLight: string;
  main2: string;
  handSoft: string;
  guide: string;
}

export function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

export function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function pulse(t: number, a: number, b: number, c: number, d: number): number {
  return smoothstep(a, b, t) * (1 - smoothstep(c, d, t));
}

/**
 * Derives a warm, cohesive designer-toy matte vinyl palette for the Quaternius mascot
 * and W3C WebXR hand from any MoveBit theme accent hex or custom color picker hex.
 */
export function deriveMascotPalette(accentHex: string): DerivedMascotPalette {
  const base = new THREE.Color();
  try {
    base.set(accentHex || '#F26D7D');
  } catch {
    base.set('#F26D7D');
  }
  const hsl = { h: 0, s: 0, l: 0 };
  base.getHSL(hsl);

  // Neutral / titanium palettes keep clean graphite-mist charm without turning muddy
  const isNeutral = hsl.s < 0.14;

  const mainCol = new THREE.Color().setHSL(
    hsl.h,
    isNeutral ? Math.min(0.12, hsl.s) : Math.max(0.46, Math.min(0.84, hsl.s)),
    isNeutral ? 0.58 : Math.max(0.58, Math.min(0.70, hsl.l)),
  );

  // Warm creamy apricot for mascot face / belly / paws & default WebXR hand
  const lightCol = new THREE.Color('#FFE2CC');
  if (!isNeutral) {
    // Add a tiny whisper (8%) of theme hue warmth so light & dark themes stay cohesive
    lightCol.lerp(new THREE.Color().setHSL(hsl.h, 0.42, 0.92), 0.14);
  } else {
    lightCol.set('#F3E7DA');
  }

  // Complementary pastel accent for belly patch & trim
  const main2Col = new THREE.Color().setHSL(
    (hsl.h + (isNeutral ? 0 : 0.08)) % 1,
    isNeutral ? 0.08 : Math.max(0.45, Math.min(0.76, hsl.s * 0.92)),
    isNeutral ? 0.78 : 0.72,
  );

  // Soft pastel clay tint when user chooses "主题色手模"
  const handSoftCol = new THREE.Color().setHSL(
    hsl.h,
    isNeutral ? 0.10 : Math.max(0.38, Math.min(0.72, hsl.s * 0.82)),
    isNeutral ? 0.72 : 0.76,
  );

  // Crisp glowing motion guide accent
  const guideCol = new THREE.Color().setHSL(
    hsl.h,
    isNeutral ? 0.10 : Math.max(0.58, Math.min(0.92, hsl.s)),
    isNeutral ? 0.80 : 0.72,
  );

  return {
    main: `#${mainCol.getHexString()}`,
    mainLight: `#${lightCol.getHexString()}`,
    main2: `#${main2Col.getHexString()}`,
    handSoft: `#${handSoftCol.getHexString()}`,
    guide: `#${guideCol.getHexString()}`,
  };
}

export function createStudioEnv(renderer: THREE.WebGLRenderer): THREE.Texture {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envRoom = new RoomEnvironment();
  const tex = pmrem.fromScene(envRoom, 0.04).texture;
  envRoom.dispose();
  pmrem.dispose();
  return tex;
}

export function setupStudioLights(
  scene: THREE.Scene,
  mode: StudioThemeMode,
  enableShadows: boolean,
): StudioLightsController {
  const hemi = new THREE.HemisphereLight(0xfff9f2, 0x3b445e, mode === 'light' ? 1.18 : 1.04);
  scene.add(hemi);

  const keyLight = new THREE.DirectionalLight(0xfff6ec, mode === 'light' ? 1.14 : 1.22);
  keyLight.position.set(3.2, 5.2, 4.4);
  if (enableShadows) {
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(512, 512);
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.camera.near = 0.5;
    keyLight.shadow.camera.far = 16;
    const d = 3.2;
    keyLight.shadow.camera.left = -d;
    keyLight.shadow.camera.right = d;
    keyLight.shadow.camera.top = d;
    keyLight.shadow.camera.bottom = -d;
  }
  scene.add(keyLight);

  const fillLight = new THREE.DirectionalLight(0xd9e8ff, mode === 'light' ? 0.44 : 0.54);
  fillLight.position.set(-3.4, 2.4, 2.8);
  scene.add(fillLight);

  const rimLight = new THREE.DirectionalLight(0xffd7e5, mode === 'light' ? 0.48 : 0.68);
  rimLight.position.set(-2.2, 3.6, -4.2);
  scene.add(rimLight);

  scene.environmentIntensity = mode === 'light' ? 0.48 : 0.42;

  return {
    update(m: StudioThemeMode) {
      if (m === 'light') {
        hemi.intensity = 1.18;
        keyLight.intensity = 1.14;
        fillLight.intensity = 0.44;
        rimLight.intensity = 0.48;
        scene.environmentIntensity = 0.48;
      } else {
        hemi.intensity = 1.04;
        keyLight.intensity = 1.22;
        fillLight.intensity = 0.54;
        rimLight.intensity = 0.68;
        scene.environmentIntensity = 0.42;
      }
    },
    dispose() {
      if (keyLight.shadow?.map) {
        keyLight.shadow.map.dispose();
      }
      scene.remove(hemi, keyLight, fillLight, rimLight);
    },
  };
}

export function createOrbitSceneHandle(opts: {
  scene: THREE.Scene;
  fov: number;
  defaultOrbit: StudioOrbit;
  cycleSec: number;
  initialPhase: number;
  onPhase: (t: number, showGuides: boolean) => void;
  onApplyTheme: (accentHex: string, mode: StudioThemeMode, handColorMode: HandColorMode) => void;
  onDispose: () => void;
}): StudioSceneHandle {
  const camera = new THREE.PerspectiveCamera(opts.fov, 1, 0.05, 50);
  const orbit: StudioOrbit = { ...opts.defaultOrbit };
  let showGuides = true;
  let lastPhase = opts.initialPhase;

  const updateCamera = (aspect: number) => {
    const safeAspect = Number.isFinite(aspect) && aspect > 0.1 ? aspect : 1;
    if (Math.abs(camera.aspect - safeAspect) > 0.002) {
      camera.aspect = safeAspect;
      camera.updateProjectionMatrix();
    }
    const cosP = Math.cos(orbit.pitch);
    const x = orbit.targetX + Math.sin(orbit.yaw) * cosP * orbit.dist;
    const y = orbit.targetY + Math.sin(orbit.pitch) * orbit.dist;
    const z = orbit.targetZ + Math.cos(orbit.yaw) * cosP * orbit.dist;
    camera.position.set(x, y, z);
    camera.lookAt(orbit.targetX, orbit.targetY, orbit.targetZ);
  };

  opts.onPhase(lastPhase, showGuides);
  updateCamera(1);

  return {
    scene: opts.scene,
    camera,
    orbit,
    cycleSec: opts.cycleSec,
    setPhase(t: number) {
      lastPhase = ((t % 1) + 1) % 1;
      opts.onPhase(lastPhase, showGuides);
    },
    setShowGuides(visible: boolean) {
      showGuides = visible;
      opts.onPhase(lastPhase, showGuides);
    },
    applyTheme(accentHex: string, mode: StudioThemeMode, handColorMode: HandColorMode) {
      opts.onApplyTheme(accentHex, mode, handColorMode);
    },
    updateCamera,
    resetOrbit() {
      Object.assign(orbit, opts.defaultOrbit);
    },
    dispose() {
      opts.onDispose();
    },
  };
}

/* =========================================================================
   SHARED GLB TEMPLATE CACHE (Loaded once per GPU session, cloned via SkeletonUtils
   so every viewport shares GPU geometry buffers with near-zero VRAM overhead!)
   ========================================================================= */
export interface LoadedGltfTemplates {
  mascot: THREE.Group;
  handRight: THREE.Group;
  handLeft: THREE.Group;
}

let cachedTemplates: LoadedGltfTemplates | null = null;
let loadingPromise: Promise<LoadedGltfTemplates> | null = null;

async function loadSingleGlb(loader: GLTFLoader, url: string): Promise<THREE.Group> {
  const gltf = await loader.loadAsync(url);
  gltf.scene.updateMatrixWorld(true);
  return gltf.scene;
}

export function getLoadedTemplatesSync(): LoadedGltfTemplates | null {
  return cachedTemplates;
}

export function preloadStudioTemplates(): Promise<LoadedGltfTemplates> {
  if (cachedTemplates) return Promise.resolve(cachedTemplates);
  if (loadingPromise) return loadingPromise;

  const loader = new GLTFLoader();
  loadingPromise = Promise.all([
    loadSingleGlb(loader, mascotGlbUrl),
    loadSingleGlb(loader, handRightGlbUrl),
    loadSingleGlb(loader, handLeftGlbUrl),
  ])
    .then(([mascot, handRight, handLeft]) => {
      cachedTemplates = { mascot, handRight, handLeft };
      loadingPromise = null;
      return cachedTemplates;
    })
    .catch((err) => {
      loadingPromise = null;
      throw err;
    });

  return loadingPromise;
}

function disposeTemplateTree(group: THREE.Object3D): void {
  const geos = new Set<THREE.BufferGeometry>();
  const mats = new Set<THREE.Material>();
  group.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.isMesh) {
      if (mesh.geometry) geos.add(mesh.geometry);
      if (Array.isArray(mesh.material)) {
        mesh.material.forEach((m) => mats.add(m));
      } else if (mesh.material) {
        mats.add(mesh.material);
      }
    }
  });
  geos.forEach((g) => g.dispose());
  mats.forEach((m) => m.dispose());
}

export function disposeStudioTemplates(): void {
  if (!cachedTemplates) return;
  disposeTemplateTree(cachedTemplates.mascot);
  disposeTemplateTree(cachedTemplates.handRight);
  disposeTemplateTree(cachedTemplates.handLeft);
  cachedTemplates = null;
  loadingPromise = null;
}
