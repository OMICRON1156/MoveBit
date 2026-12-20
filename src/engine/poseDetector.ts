import { PoseLandmarker } from '@mediapipe/tasks-vision';
import type { NormalizedLandmark, PrivacyMode } from '../types/models';
import { getSharedVisionFileset } from './visionResolver';

const UPPER_BODY_CONNECTIONS: Array<[number, number]> = [
  [11, 12], // shoulders
  [11, 13], [13, 15], // left arm
  [12, 14], [14, 16], // right arm
  [11, 23], [12, 24], [23, 24], // torso
  [23, 25], [24, 26], // thighs
  [25, 27], [26, 28]  // calves
];

export class LocalPoseEngine {
  private landmarker: PoseLandmarker | null = null;
  private initializing: Promise<void> | null = null;
  private lastTimestampMs = 0;

  public async init(wasmUrl: string, modelUrl: string): Promise<void> {
    if (this.landmarker) return;
    if (this.initializing) return this.initializing;

    this.initializing = (async () => {
      const vision = await getSharedVisionFileset(wasmUrl);
      // Use XNNPACK SIMD CPU delegate by default: runs smoothly at 45-55 FPS while
      // keeping all inference buffers inside the disposable overlay renderer (avoiding
      // ~150 MB of permanent WebGL shader/heap retention in Chromium's gpu-process).
      try {
        this.landmarker = await PoseLandmarker.createFromOptions(vision, {
          baseOptions: { modelAssetPath: modelUrl, delegate: 'CPU' },
          runningMode: 'VIDEO',
          numPoses: 1,
          minPoseDetectionConfidence: 0.4,
          minPosePresenceConfidence: 0.4,
          minTrackingConfidence: 0.4
        });
      } catch {
        this.landmarker = await PoseLandmarker.createFromOptions(vision, {
          baseOptions: { modelAssetPath: modelUrl, delegate: 'GPU' },
          runningMode: 'VIDEO',
          numPoses: 1,
          minPoseDetectionConfidence: 0.4,
          minPosePresenceConfidence: 0.4,
          minTrackingConfidence: 0.4
        });
      }
    })();

    return this.initializing;
  }

  public detectVideo(source: HTMLVideoElement | HTMLCanvasElement, timestampMs: number): NormalizedLandmark[] | null {
    const ready =
      source instanceof HTMLVideoElement
        ? source.readyState >= 2 && source.videoWidth > 0 && source.videoHeight > 0
        : source.width > 0 && source.height > 0;
    if (!this.landmarker || !ready) return null;
    const safeTs = Math.max(Math.round(timestampMs), this.lastTimestampMs + 1);
    this.lastTimestampMs = safeTs;
    try {
      const res = this.landmarker.detectForVideo(source, safeTs);
      if (res.landmarks && res.landmarks.length > 0) {
        return res.landmarks[0] as NormalizedLandmark[];
      }
    } catch {
      // Transient video timestamp edge case
    }
    return null;
  }

  public dispose(): void {
    try {
      this.landmarker?.close();
    } catch {
      // Ignore dispose errors
    }
    this.landmarker = null;
    this.initializing = null;
    this.lastTimestampMs = 0;
  }
}

export function drawPoseCanvas(
  canvas: HTMLCanvasElement,
  landmarks: NormalizedLandmark[] | null,
  privacy: PrivacyMode,
  accentColor: string,
  inTargetPose: boolean
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);

  if (privacy === 'stick') {
    // Clean soft dark backdrop for stick-figure privacy mode
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, '#16202C');
    grad.addColorStop(1, '#203042');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
  }

  if (!landmarks || landmarks.length < 17) return;

  // Mirror X coordinates to match mirrored webcam preview
  const pt = (idx: number) => {
    const p = landmarks[idx];
    if (!p || (p.visibility !== undefined && p.visibility < 0.32)) return null;
    return { x: (1 - p.x) * w, y: p.y * h };
  };

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const strokeColor = inTargetPose ? accentColor : privacy === 'stick' ? 'rgba(232, 240, 248, 0.90)' : 'rgba(255, 255, 255, 0.65)';
  ctx.strokeStyle = strokeColor;
  ctx.lineWidth = privacy === 'stick' ? 6 : 3.2;

  for (const [aIdx, bIdx] of UPPER_BODY_CONNECTIONS) {
    const a = pt(aIdx);
    const b = pt(bIdx);
    if (!a || !b) continue;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }

  // Stylized head circle in privacy stick/blur mode, subtle dot in live mode
  const nose = pt(0);
  const ls = pt(11);
  const rs = pt(12);
  if (nose) {
    const headR = ls && rs ? Math.max(16, Math.min(44, Math.hypot(ls.x - rs.x, ls.y - rs.y) * 0.28)) : 24;
    if (privacy === 'stick' || privacy === 'blur') {
      ctx.beginPath();
      ctx.arc(nose.x, nose.y - headR * 0.1, headR, 0, Math.PI * 2);
      ctx.fillStyle = inTargetPose ? accentColor : 'rgba(232, 240, 248, 0.92)';
      ctx.fill();
      if (ls && rs) {
        const neckX = (ls.x + rs.x) * 0.5;
        const neckY = (ls.y + rs.y) * 0.5;
        ctx.beginPath();
        ctx.moveTo(nose.x, nose.y + headR * 0.8);
        ctx.lineTo(neckX, neckY);
        ctx.stroke();
      }
    } else {
      ctx.beginPath();
      ctx.arc(nose.x, nose.y, 5, 0, Math.PI * 2);
      ctx.fillStyle = accentColor;
      ctx.fill();
    }
  }

  // Subtle joint accent markers
  for (const idx of [11, 12, 13, 14, 15, 16]) {
    const p = pt(idx);
    if (!p) continue;
    ctx.beginPath();
    ctx.arc(p.x, p.y, privacy === 'stick' ? 5.5 : 4, 0, Math.PI * 2);
    ctx.fillStyle = inTargetPose ? accentColor : '#FFFFFF';
    ctx.fill();
  }

  ctx.restore();
}
