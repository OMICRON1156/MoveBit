import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

const iconsDir = path.join(rootDir, 'assets', 'icons');
const publicWasmDir = path.join(rootDir, 'public', 'wasm');
const publicModelsDir = path.join(rootDir, 'public', 'models');

fs.mkdirSync(iconsDir, { recursive: true });
fs.mkdirSync(publicWasmDir, { recursive: true });
fs.mkdirSync(publicModelsDir, { recursive: true });

// ---- Verify Unified Apple G2 Brand Icons (app.png, app.ico, mac-icon.png, multi-DPI tray icons) ----
const requiredIcons = [
  'app.png',
  'app.ico',
  'mac-icon.png',
  'tray-active.ico',
  'tray-paused.ico',
  'tray-active.png',
  'tray-active@2x.png',
  'tray-paused.png',
  'tray-paused@2x.png'
];
const missingIcons = requiredIcons.filter((f) => !fs.existsSync(path.join(iconsDir, f)));
if (missingIcons.length > 0) {
  console.warn('[prepare-assets] Warning: missing brand icons in assets/icons/:', missingIcons.join(', '));
} else {
  console.log('[prepare-assets] Unified Apple brand icons verified in assets/icons/');
}

// ---- Copy ONLY active SIMD MediaPipe WASM pair (saves ~21 MB over unused nosimd/module variants) ----
const mpWasmSrc = path.join(rootDir, 'node_modules', '@mediapipe', 'tasks-vision', 'wasm');
const requiredWasmFiles = ['vision_wasm_internal.js', 'vision_wasm_internal.wasm'];
if (fs.existsSync(mpWasmSrc)) {
  for (const existing of fs.readdirSync(publicWasmDir)) {
    if (!requiredWasmFiles.includes(existing)) {
      fs.rmSync(path.join(publicWasmDir, existing), { force: true });
    }
  }
  for (const file of requiredWasmFiles) {
    const src = path.join(mpWasmSrc, file);
    if (fs.existsSync(src)) {
      fs.copyFileSync(src, path.join(publicWasmDir, file));
    }
  }
  console.log('[prepare-assets] Synced slim SIMD MediaPipe WASM files to public/wasm/');
} else {
  console.warn('[prepare-assets] Warning: @mediapipe/tasks-vision/wasm not found yet (run npm install first).');
}

// ---- Verify or Download MediaPipe Offline Models (Pose + Hand Landmarker) ----
const requiredModels = [
  {
    name: 'pose_landmarker_lite.task',
    url: 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/latest/pose_landmarker_lite.task',
    minBytes: 1_000_000
  },
  {
    name: 'hand_landmarker.task',
    url: 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/latest/hand_landmarker.task',
    minBytes: 1_000_000
  }
];

for (const item of requiredModels) {
  const modelPath = path.join(publicModelsDir, item.name);
  if (fs.existsSync(modelPath) && fs.statSync(modelPath).size > item.minBytes) {
    console.log(`[prepare-assets] Offline model ready (${item.name}):`, (fs.statSync(modelPath).size / 1024 / 1024).toFixed(2), 'MB');
    continue;
  }
  console.log(`[prepare-assets] Downloading official MediaPipe ${item.name}...`);
  try {
    const res = await fetch(item.url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const arr = Buffer.from(await res.arrayBuffer());
    if (arr.length < item.minBytes) throw new Error(`Unexpected small file: ${arr.length} bytes`);
    fs.writeFileSync(modelPath, arr);
    console.log(`[prepare-assets] Downloaded ${item.name}:`, (arr.length / 1024 / 1024).toFixed(2), 'MB');
  } catch (err) {
    console.error(`[prepare-assets] Could not download ${item.name} automatically:`, err.message);
    process.exitCode = 1;
  }
}
