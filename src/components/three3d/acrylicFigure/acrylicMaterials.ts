import * as THREE from 'three';

export type AcrylicThemeMode = 'light' | 'dark';

export interface AcrylicOrbit {
  yaw: number;
  pitch: number;
  dist: number;
  targetX: number;
  targetY: number;
  targetZ: number;
}

export interface AcrylicPartConc {
  head: number;  // 0.15 .. 0.95
  torso: number; // 0.15 .. 0.95
  limbs: number; // 0.15 .. 0.95
  props: number; // 0.10 .. 0.85
}

export const DEFAULT_ACRYLIC_CONC: AcrylicPartConc = {
  head: 0.35,
  torso: 0.72,
  limbs: 0.48,
  props: 0.28,
};

export interface AcrylicSceneHandle {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  orbit: AcrylicOrbit;
  defaultOrbit: AcrylicOrbit;
  cycleSec: number;
  setPhase: (phase01: number) => void;
  applyTheme: (accentHex: string, mode: AcrylicThemeMode, conc: AcrylicPartConc) => void;
  setShowGuides: (visible: boolean) => void;
  updateCamera: (aspect: number) => void;
  resetOrbit: () => void;
  dispose: () => void;
}

export interface AcrylicLightsController {
  update: (mode: AcrylicThemeMode) => void;
  dispose: () => void;
}

export interface AcrylicDerivedPalette {
  torsoTint: string;
  limbTint: string;
  rimTint: string;
  headTint: string;
  guideTint: string;
}

const CURATED_A1_PALETTES: Record<string, Record<AcrylicThemeMode, AcrylicDerivedPalette>> = {
  '#F26D7D': {
    dark: { torsoTint: '#DF6D7D', limbTint: '#EEA3AB', rimTint: '#FFD2D8', headTint: '#F2F3F7', guideTint: '#FF98A8' },
    light: { torsoTint: '#D4566A', limbTint: '#E6919D', rimTint: '#F27C8E', headTint: '#F6F7FA', guideTint: '#CF4058' },
  },
  '#CF4058': {
    dark: { torsoTint: '#DF6D7D', limbTint: '#EEA3AB', rimTint: '#FFD2D8', headTint: '#F2F3F7', guideTint: '#FF98A8' },
    light: { torsoTint: '#D4566A', limbTint: '#E6919D', rimTint: '#F27C8E', headTint: '#F6F7FA', guideTint: '#CF4058' },
  },
  '#4E9DFF': {
    dark: { torsoTint: '#4A93EA', limbTint: '#94C2F7', rimTint: '#CBE4FF', headTint: '#F2F5FA', guideTint: '#7EC0FF' },
    light: { torsoTint: '#2E78D8', limbTint: '#7AB1F2', rimTint: '#4C96EE', headTint: '#F5F7FB', guideTint: '#1B6FE0' },
  },
  '#1B6FE0': {
    dark: { torsoTint: '#4A93EA', limbTint: '#94C2F7', rimTint: '#CBE4FF', headTint: '#F2F5FA', guideTint: '#7EC0FF' },
    light: { torsoTint: '#2E78D8', limbTint: '#7AB1F2', rimTint: '#4C96EE', headTint: '#F5F7FB', guideTint: '#1B6FE0' },
  },
  '#38C99B': {
    dark: { torsoTint: '#36B88F', limbTint: '#8CDCC2', rimTint: '#C8F5E6', headTint: '#F1F7F5', guideTint: '#6CE6BE' },
    light: { torsoTint: '#1E9872', limbTint: '#70C9AC', rimTint: '#38B88E', headTint: '#F4F8F7', guideTint: '#148C68' },
  },
  '#148C68': {
    dark: { torsoTint: '#36B88F', limbTint: '#8CDCC2', rimTint: '#C8F5E6', headTint: '#F1F7F5', guideTint: '#6CE6BE' },
    light: { torsoTint: '#1E9872', limbTint: '#70C9AC', rimTint: '#38B88E', headTint: '#F4F8F7', guideTint: '#148C68' },
  },
  '#A986F7': {
    dark: { torsoTint: '#9B7AE6', limbTint: '#C8B4F7', rimTint: '#E5DAFF', headTint: '#F4F2FA', guideTint: '#C4A8FF' },
    light: { torsoTint: '#7854CC', limbTint: '#B29AE8', rimTint: '#9270E0', headTint: '#F6F4FA', guideTint: '#6E46C8' },
  },
  '#6E46C8': {
    dark: { torsoTint: '#9B7AE6', limbTint: '#C8B4F7', rimTint: '#E5DAFF', headTint: '#F4F2FA', guideTint: '#C4A8FF' },
    light: { torsoTint: '#7854CC', limbTint: '#B29AE8', rimTint: '#9270E0', headTint: '#F6F4FA', guideTint: '#6E46C8' },
  },
  '#D8DBE0': {
    dark: { torsoTint: '#9DA5B5', limbTint: '#C7CDD9', rimTint: '#EBEEF5', headTint: '#F4F5F8', guideTint: '#DCE1EB' },
    light: { torsoTint: '#636C7D', limbTint: '#9EA7B8', rimTint: '#798396', headTint: '#F5F6F9', guideTint: '#4A5260' },
  },
  '#2C2F36': {
    dark: { torsoTint: '#9DA5B5', limbTint: '#C7CDD9', rimTint: '#EBEEF5', headTint: '#F4F5F8', guideTint: '#DCE1EB' },
    light: { torsoTint: '#636C7D', limbTint: '#9EA7B8', rimTint: '#798396', headTint: '#F5F6F9', guideTint: '#4A5260' },
  },
};

export function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function smoothstep(e0: number, e1: number, x: number): number {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
}

export function pulse(t: number, a: number, b: number, c: number, d: number): number {
  if (t <= a || t >= d) return 0;
  if (t < b) return smoothstep(a, b, t);
  if (t > c) return 1 - smoothstep(c, d, t);
  return 1;
}

export function deriveAcrylicPalette(hex: string, mode: AcrylicThemeMode): AcrylicDerivedPalette {
  const clean = (hex || '#F26D7D').trim().toUpperCase();
  if (CURATED_A1_PALETTES[clean]) {
    return CURATED_A1_PALETTES[clean][mode];
  }
  const c = new THREE.Color();
  try {
    c.set(clean);
  } catch {
    c.set('#F26D7D');
  }
  const hsl = { h: 0, s: 0, l: 0 };
  c.getHSL(hsl);
  const sat = clamp(hsl.s, 0.14, 0.78);
  const mk = (h: number, s: number, l: number) =>
    '#' + new THREE.Color().setHSL((h + 1) % 1, clamp(s, 0, 1), clamp(l, 0, 1)).getHexString().toUpperCase();

  if (mode === 'dark') {
    const torsoTint = mk(hsl.h, sat, clamp(hsl.l, 0.56, 0.68));
    return {
      torsoTint,
      limbTint: mk(hsl.h, clamp(sat * 0.84, 0.12, 0.70), 0.78),
      rimTint: mk(hsl.h, clamp(sat * 0.72, 0.10, 0.62), 0.90),
      headTint: '#F3F4F8',
      guideTint: mk(hsl.h, clamp(sat * 0.92, 0.16, 0.82), 0.76),
    };
  }
  const torsoTint = mk(hsl.h, sat, clamp(hsl.l, 0.44, 0.58));
  return {
    torsoTint,
    limbTint: mk(hsl.h, clamp(sat * 0.80, 0.12, 0.68), 0.72),
    rimTint: mk(hsl.h, clamp(sat * 0.85, 0.14, 0.74), 0.66),
    headTint: '#F6F7FA',
    guideTint: torsoTint,
  };
}

// =========================================================================
// Single Tiny Cached 128x128 Micro-Frost Bump Texture (minimal GPU RAM!)
// =========================================================================
let cachedFrostBump: THREE.CanvasTexture | null = null;

export function getAcrylicFrostBump(): THREE.CanvasTexture {
  if (cachedFrostBump) return cachedFrostBump;
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  let seed = 41207;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < size * size; i++) {
    const v = 118 + Math.floor((rand() + rand()) * 10);
    const idx = i * 4;
    img.data[idx] = v;
    img.data[idx + 1] = v;
    img.data[idx + 2] = v;
    img.data[idx + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  cachedFrostBump = tex;
  return tex;
}

export function disposeAcrylicTextureCaches(): void {
  if (cachedFrostBump) {
    cachedFrostBump.dispose();
    cachedFrostBump = null;
  }
}

// =========================================================================
// Alpha-Safe Velvety Frosted PMMA Acrylic Fresnel Shader (Three.js 0.187)
// Works cleanly over `alpha: true` transparent HUD & Library cards with:
//   - Zero black-refraction artifacts
//   - Zero extra transmissionRenderTarget GPU VRAM
//   - Authentic optical Fresnel edge thickening (clearer center, luminous
//     higher-opacity frosted rim) matching A1 concept art!
// =========================================================================
interface A1FresnelUniforms {
  uA1RimColor: { value: THREE.Color };
  uA1RimAdd: { value: number };
  uA1RimMix: { value: number };
  uA1RimPow: { value: number };
  uA1EdgeAlpha: { value: number };
}

function attachA1FrostedAlphaShader(
  mat: THREE.MeshPhysicalMaterial,
  pow = 2.05,
): A1FresnelUniforms {
  const uniforms: A1FresnelUniforms = {
    uA1RimColor: { value: new THREE.Color('#FFFFFF') },
    uA1RimAdd: { value: 0.38 },
    uA1RimMix: { value: 0.0 },
    uA1RimPow: { value: pow },
    uA1EdgeAlpha: { value: 0.94 },
  };
  mat.customProgramCacheKey = () => 'movebit-a1-alpha-frosted-v1';
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uA1RimColor = uniforms.uA1RimColor;
    shader.uniforms.uA1RimAdd = uniforms.uA1RimAdd;
    shader.uniforms.uA1RimMix = uniforms.uA1RimMix;
    shader.uniforms.uA1RimPow = uniforms.uA1RimPow;
    shader.uniforms.uA1EdgeAlpha = uniforms.uA1EdgeAlpha;

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <common>',
      `#include <common>
uniform vec3 uA1RimColor;
uniform float uA1RimAdd;
uniform float uA1RimMix;
uniform float uA1RimPow;
uniform float uA1EdgeAlpha;`,
    );

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `float a1NV = clamp(abs(dot(normalize(normal), normalize(geometryViewDir))), 0.0, 1.0);
float a1Rim = pow(1.0 - a1NV, uA1RimPow);
outgoingLight = mix(outgoingLight, uA1RimColor, a1Rim * uA1RimMix);
outgoingLight += uA1RimColor * (a1Rim * uA1RimAdd);
diffuseColor.a = mix(diffuseColor.a, uA1EdgeAlpha, pow(1.0 - a1NV, 1.65));
#include <opaque_fragment>`,
    );
  };
  return uniforms;
}

// =========================================================================
// Clean Studio PMREM Environment Map (mode-aware for Dark & Light UI)
// =========================================================================
export function createAcrylicStudioEnv(
  renderer: THREE.WebGLRenderer,
  mode: AcrylicThemeMode,
): THREE.Texture {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const envScene = new THREE.Scene();
  const dark = mode === 'dark';

  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  const g = ctx.createLinearGradient(0, 0, 0, 64);
  if (dark) {
    g.addColorStop(0.0, '#A5AAB8');
    g.addColorStop(0.38, '#5E636E');
    g.addColorStop(0.68, '#414550');
    g.addColorStop(1.0, '#535865');
  } else {
    g.addColorStop(0.0, '#FFFFFF');
    g.addColorStop(0.45, '#ECEFF6');
    g.addColorStop(0.75, '#CED5E2');
    g.addColorStop(1.0, '#E1E6F0');
  }
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;

  envScene.add(
    new THREE.Mesh(
      new THREE.SphereGeometry(14, 20, 14),
      new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide }),
    ),
  );

  const topBox = new THREE.Mesh(
    new THREE.PlaneGeometry(13, 11),
    new THREE.MeshBasicMaterial({ color: 0xffffff }),
  );
  topBox.material.color.multiplyScalar(dark ? 2.1 : 1.85);
  topBox.position.set(0, 8.0, 2.0);
  topBox.rotation.x = Math.PI / 2;
  envScene.add(topBox);

  const leftCard = new THREE.Mesh(
    new THREE.PlaneGeometry(5.5, 11),
    new THREE.MeshBasicMaterial({ color: 0xf7f9ff }),
  );
  leftCard.material.color.multiplyScalar(dark ? 2.15 : 1.75);
  leftCard.position.set(-9.4, 2.0, 3.6);
  leftCard.lookAt(0, 0, 0);
  envScene.add(leftCard);

  const rightCard = new THREE.Mesh(
    new THREE.PlaneGeometry(5.0, 11),
    new THREE.MeshBasicMaterial({ color: 0xfef7f8 }),
  );
  rightCard.material.color.multiplyScalar(dark ? 1.85 : 1.45);
  rightCard.position.set(9.4, 2.0, -2.5);
  rightCard.lookAt(0, 0, 0);
  envScene.add(rightCard);

  if (!dark) {
    const shade = new THREE.MeshBasicMaterial({ color: 0x626c7e });
    for (const sx of [-1, 1]) {
      const fin = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 12), shade);
      fin.position.set(sx * 10.0, 0.5, -4.5);
      fin.rotation.y = -sx * 1.15;
      envScene.add(fin);
    }
  }

  const rt = pmrem.fromScene(envScene, 0.042);
  tex.dispose();
  envScene.traverse((o) => {
    if (o instanceof THREE.Mesh) {
      o.geometry.dispose();
      if (Array.isArray(o.material)) o.material.forEach((m) => m.dispose());
      else o.material.dispose();
    }
  });
  pmrem.dispose();
  return rt.texture;
}

export function setupAcrylicStudioLights(
  scene: THREE.Scene,
  mode: AcrylicThemeMode,
  enableShadows = true,
): AcrylicLightsController {
  const hemi = new THREE.HemisphereLight(0xffffff, 0x3b3e48, 0.96);
  scene.add(hemi);

  const key = new THREE.DirectionalLight(0xffffff, 1.46);
  key.position.set(2.8, 5.2, 4.0);
  if (enableShadows) {
    key.castShadow = true;
    key.shadow.mapSize.set(512, 512);
    key.shadow.camera.near = 0.5;
    key.shadow.camera.far = 14;
    key.shadow.camera.left = -2.4;
    key.shadow.camera.right = 2.4;
    key.shadow.camera.top = 2.4;
    key.shadow.camera.bottom = -2.4;
    key.shadow.bias = -0.0006;
    key.shadow.radius = 4;
  }
  scene.add(key);

  const rim = new THREE.DirectionalLight(0xf6f8ff, 0.94);
  rim.position.set(-3.4, 2.4, -2.6);
  scene.add(rim);

  const fill = new THREE.DirectionalLight(0xfff5f7, 0.58);
  fill.position.set(2.4, 1.2, 3.0);
  scene.add(fill);

  const update = (m: AcrylicThemeMode) => {
    const dark = m === 'dark';
    hemi.intensity = dark ? 0.94 : 1.06;
    key.intensity = dark ? 1.48 : 1.28;
    rim.intensity = dark ? 0.98 : 0.72;
    fill.intensity = dark ? 0.60 : 0.44;
  };
  update(mode);

  return {
    update,
    dispose() {
      if (key.shadow.map) {
        key.shadow.map.dispose();
        key.shadow.map = null;
      }
      if (key.shadow.mapPass) {
        key.shadow.mapPass.dispose();
        key.shadow.mapPass = null;
      }
      scene.remove(hemi, key, rim, fill);
      hemi.dispose();
      key.dispose();
      rim.dispose();
      fill.dispose();
    },
  };
}

// =========================================================================
// Unified A1 Velvety Frosted Acrylic Material Bundle
// =========================================================================
export interface A1AcrylicMaterials {
  head: THREE.MeshPhysicalMaterial;
  torso: THREE.MeshPhysicalMaterial;
  limbs: THREE.MeshPhysicalMaterial;
  footSolid: THREE.MeshPhysicalMaterial;
  props: THREE.MeshPhysicalMaterial;
  guideLine: THREE.MeshBasicMaterial;
  shadow: THREE.ShadowMaterial;
  applyTheme: (accentHex: string, mode: AcrylicThemeMode, conc: AcrylicPartConc) => void;
  dispose: () => void;
}

const C1 = new THREE.Color();
const C2 = new THREE.Color();
function mixHex(a: string, b: string, t: number): THREE.Color {
  return C1.set(a).lerp(C2.set(b), clamp(t, 0, 1)).clone();
}

export function createA1AcrylicMaterials(
  accentHex: string,
  mode: AcrylicThemeMode,
  conc: AcrylicPartConc = DEFAULT_ACRYLIC_CONC,
): A1AcrylicMaterials {
  const frostBump = getAcrylicFrostBump();

  const makeMat = (bumpScale: number, pow = 2.05) => {
    const m = new THREE.MeshPhysicalMaterial({
      transparent: true,
      depthWrite: true,
      bumpMap: frostBump,
      bumpScale,
      clearcoat: 0.34,
      clearcoatRoughness: 0.32,
      sheen: 0.88,
      sheenRoughness: 0.46,
      envMapIntensity: 1.14,
    });
    const rim = attachA1FrostedAlphaShader(m, pow);
    return { m, rim };
  };

  const headM = makeMat(0.0022, 2.00);
  const torsoM = makeMat(0.0026, 2.15);
  const limbsM = makeMat(0.0020, 1.95);
  const footM = makeMat(0.0022, 2.05);
  const propsM = makeMat(0.0022, 2.00);

  const guideLine = new THREE.MeshBasicMaterial({
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
  });
  const shadow = new THREE.ShadowMaterial({ opacity: 0.28 });

  const applyTheme = (hex: string, m: AcrylicThemeMode, c: AcrylicPartConc) => {
    const dark = m === 'dark';
    const pal = deriveAcrylicPalette(hex, m);

    // 1. Head: Milky pearl-white frosted orb (35% default -> airy translucent core + luminous milky rim)
    const hc = clamp(c.head, 0.15, 0.95);
    headM.m.color.set(dark ? pal.headTint : '#E8EDF5');
    headM.m.roughness = lerp(0.26, 0.52, hc);
    headM.m.opacity = dark
      ? lerp(0.56, 0.96, (hc - 0.15) / 0.80)
      : lerp(0.72, 0.98, (hc - 0.15) / 0.80);
    headM.m.emissive.set(dark ? '#D8DCE6' : '#FFFFFF');
    headM.m.emissiveIntensity = dark ? 0.18 : 0.02;
    headM.m.sheenColor.set('#FFFFFF');
    headM.rim.uA1EdgeAlpha.value = lerp(0.84, 0.99, hc);
    if (dark) {
      headM.rim.uA1RimColor.value.set('#FFFFFF');
      headM.rim.uA1RimAdd.value = 0.56;
      headM.rim.uA1RimMix.value = 0;
    } else {
      headM.rim.uA1RimColor.value.set('#687791');
      headM.rim.uA1RimAdd.value = 0.0;
      headM.rim.uA1RimMix.value = 0.50;
    }

    // 2. Torso & Hand Palm/Forearm: Rich sakura/theme velvet frosted acrylic (72% default -> denser anchor!)
    const tc = clamp(c.torso, 0.15, 0.95);
    torsoM.m.color.copy(mixHex(pal.limbTint, pal.torsoTint, clamp(0.25 + tc * 0.75, 0, 1)));
    torsoM.m.roughness = lerp(0.30, 0.54, tc);
    torsoM.m.opacity = lerp(0.60, 0.98, (tc - 0.15) / 0.80);
    torsoM.m.emissive.set(pal.torsoTint);
    torsoM.m.emissiveIntensity = dark ? 0.15 : 0.04;
    torsoM.m.sheenColor.set(pal.rimTint);
    torsoM.rim.uA1EdgeAlpha.value = lerp(0.88, 1.0, tc);
    if (dark) {
      torsoM.rim.uA1RimColor.value.set(pal.rimTint);
      torsoM.rim.uA1RimAdd.value = 0.44;
      torsoM.rim.uA1RimMix.value = 0;
    } else {
      torsoM.rim.uA1RimColor.value.set(pal.torsoTint);
      torsoM.rim.uA1RimAdd.value = 0.03;
      torsoM.rim.uA1RimMix.value = 0.28;
    }

    // 3. Cylindrical Limbs & Fingers: Translucent tinted frosted acrylic (48% default -> lets crossing torso shine softly through!)
    const lc = clamp(c.limbs, 0.15, 0.95);
    limbsM.m.color.copy(mixHex(pal.limbTint, pal.torsoTint, clamp(0.14 + lc * 0.48, 0, 1)));
    limbsM.m.roughness = lerp(0.24, 0.48, lc);
    limbsM.m.opacity = lerp(0.42, 0.94, (lc - 0.15) / 0.80);
    limbsM.m.emissive.set(pal.torsoTint);
    limbsM.m.emissiveIntensity = dark ? 0.16 : 0.05;
    limbsM.m.sheenColor.set(pal.rimTint);
    limbsM.rim.uA1EdgeAlpha.value = lerp(0.82, 0.98, lc);
    if (dark) {
      limbsM.rim.uA1RimColor.value.set(pal.rimTint);
      limbsM.rim.uA1RimAdd.value = 0.54;
      limbsM.rim.uA1RimMix.value = 0;
    } else {
      limbsM.rim.uA1RimColor.value.set(pal.torsoTint);
      limbsM.rim.uA1RimAdd.value = 0.04;
      limbsM.rim.uA1RimMix.value = 0.34;
    }

    // 4. Pure Single-Tone Frosted Leg & Foot Close-Up (zero white cap!)
    const fc = clamp((c.limbs + c.torso) * 0.5, 0.15, 0.95);
    footM.m.color.copy(mixHex(pal.limbTint, pal.torsoTint, 0.56));
    footM.m.roughness = lerp(0.28, 0.50, fc);
    footM.m.opacity = lerp(0.56, 0.96, (fc - 0.15) / 0.80);
    footM.m.emissive.set(pal.torsoTint);
    footM.m.emissiveIntensity = dark ? 0.15 : 0.05;
    footM.m.sheenColor.set(pal.rimTint);
    footM.rim.uA1EdgeAlpha.value = lerp(0.86, 0.99, fc);
    if (dark) {
      footM.rim.uA1RimColor.value.set(pal.rimTint);
      footM.rim.uA1RimAdd.value = 0.48;
      footM.rim.uA1RimMix.value = 0;
    } else {
      footM.rim.uA1RimColor.value.set(pal.torsoTint);
      footM.rim.uA1RimAdd.value = 0.04;
      footM.rim.uA1RimMix.value = 0.32;
    }

    // 5. Low-Opacity Smoked Frosted Stool, Desk Slab & Floor Disc (28% default!)
    const pc = clamp(c.props, 0.10, 0.85);
    propsM.m.color.set(dark ? '#A6AEBE' : '#D5DCE8');
    propsM.m.roughness = lerp(0.24, 0.48, pc);
    propsM.m.opacity = lerp(0.26, 0.82, (pc - 0.10) / 0.75);
    propsM.m.emissive.set(dark ? '#454A57' : '#FFFFFF');
    propsM.m.emissiveIntensity = dark ? 0.08 : 0.02;
    propsM.rim.uA1EdgeAlpha.value = lerp(0.54, 0.92, pc);
    if (dark) {
      propsM.rim.uA1RimColor.value.set('#D4DBE8');
      propsM.rim.uA1RimAdd.value = 0.32;
      propsM.rim.uA1RimMix.value = 0;
    } else {
      propsM.rim.uA1RimColor.value.set('#7A869C');
      propsM.rim.uA1RimAdd.value = 0.02;
      propsM.rim.uA1RimMix.value = 0.36;
    }

    guideLine.color.set(pal.guideTint);
    guideLine.opacity = dark ? 0.74 : 0.62;
    shadow.opacity = dark ? 0.32 : 0.16;
  };

  applyTheme(accentHex, mode, conc);

  return {
    head: headM.m,
    torso: torsoM.m,
    limbs: limbsM.m,
    footSolid: footM.m,
    props: propsM.m,
    guideLine,
    shadow,
    applyTheme,
    dispose() {
      [headM.m, torsoM.m, limbsM.m, footM.m, propsM.m, guideLine, shadow].forEach((m) => m.dispose());
    },
  };
}

export function enableAcrylicShadows(root: THREE.Object3D): void {
  root.traverse((o) => {
    if (
      o instanceof THREE.Mesh &&
      !(o.material instanceof THREE.ShadowMaterial) &&
      !(o.material instanceof THREE.MeshBasicMaterial)
    ) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
}

export function createOrbitSceneHandle(opts: {
  scene: THREE.Scene;
  fov: number;
  defaultOrbit: AcrylicOrbit;
  cycleSec: number;
  initialPhase: number;
  onPhase: (t: number, showGuides: boolean) => void;
  onApplyTheme: (accentHex: string, mode: AcrylicThemeMode, conc: AcrylicPartConc) => void;
  onDispose: () => void;
}): AcrylicSceneHandle {
  let showGuides = true;
  const camera = new THREE.PerspectiveCamera(opts.fov, 1, 0.1, 40);
  const defaultOrbit: AcrylicOrbit = { ...opts.defaultOrbit };
  const orbit: AcrylicOrbit = { ...opts.defaultOrbit };

  const setPhase = (phase01: number) => {
    const t = ((phase01 % 1) + 1) % 1;
    opts.onPhase(t, showGuides);
  };

  setPhase(opts.initialPhase);

  return {
    scene: opts.scene,
    camera,
    orbit,
    defaultOrbit,
    cycleSec: opts.cycleSec,
    setPhase,
    applyTheme: opts.onApplyTheme,
    setShowGuides(v) {
      showGuides = v;
    },
    updateCamera(aspect) {
      camera.aspect = Math.max(0.2, aspect);
      camera.updateProjectionMatrix();
      const cosP = Math.cos(orbit.pitch);
      camera.position.set(
        orbit.targetX + Math.sin(orbit.yaw) * cosP * orbit.dist,
        orbit.targetY + Math.sin(orbit.pitch) * orbit.dist,
        orbit.targetZ + Math.cos(orbit.yaw) * cosP * orbit.dist,
      );
      camera.lookAt(orbit.targetX, orbit.targetY, orbit.targetZ);
    },
    resetOrbit() {
      Object.assign(orbit, defaultOrbit);
    },
    dispose: opts.onDispose,
  };
}
