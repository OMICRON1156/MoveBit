import { HandLandmarker } from '@mediapipe/tasks-vision';
import type { NormalizedLandmark, PrivacyMode } from '../types/models';
import { getSharedVisionFileset } from './visionResolver';

const HAND_CONNECTIONS: Array<[number, number]> = [
  [0, 1], [1, 2], [2, 3], [3, 4],       // Thumb
  [0, 5], [5, 6], [6, 7], [7, 8],       // Index
  [0, 9], [9, 10], [10, 11], [11, 12],  // Middle
  [0, 13], [13, 14], [14, 15], [15, 16],// Ring
  [0, 17], [17, 18], [18, 19], [19, 20],// Pinky
  [5, 9], [9, 13], [13, 17]             // Palm arch
];

const FINGERTIP_INDICES = new Set([4, 8, 12, 16, 20]);

export class LocalHandEngine {
  private landmarker: HandLandmarker | null = null;
  private initializing: Promise<void> | null = null;
  private lastTimestampMs = 0;

  public async init(wasmUrl: string, handModelUrl: string): Promise<void> {
    if (this.landmarker) return;
    if (this.initializing) return this.initializing;

    this.initializing = (async () => {
      const vision = await getSharedVisionFileset(wasmUrl);
      // XNNPACK SIMD CPU delegate runs cleanly at ~40 FPS and frees 100% of WASM
      // memory the instant the workout overlay closes instead of bloating gpu-process.
      try {
        this.landmarker = await HandLandmarker.createFromOptions(vision, {
          baseOptions: { modelAssetPath: handModelUrl, delegate: 'CPU' },
          runningMode: 'VIDEO',
          numHands: 2,
          minHandDetectionConfidence: 0.35,
          minHandPresenceConfidence: 0.35,
          minTrackingConfidence: 0.35
        });
      } catch {
        this.landmarker = await HandLandmarker.createFromOptions(vision, {
          baseOptions: { modelAssetPath: handModelUrl, delegate: 'GPU' },
          runningMode: 'VIDEO',
          numHands: 2,
          minHandDetectionConfidence: 0.35,
          minHandPresenceConfidence: 0.35,
          minTrackingConfidence: 0.35
        });
      }
    })();

    return this.initializing;
  }

  public detectVideo(source: HTMLVideoElement | HTMLCanvasElement, timestampMs: number): NormalizedLandmark[][] {
    const ready =
      source instanceof HTMLVideoElement
        ? source.readyState >= 2 && source.videoWidth > 0 && source.videoHeight > 0
        : source.width > 0 && source.height > 0;
    if (!this.landmarker || !ready) return [];
    const safeTs = Math.max(Math.round(timestampMs), this.lastTimestampMs + 1);
    this.lastTimestampMs = safeTs;
    try {
      const res = this.landmarker.detectForVideo(source, safeTs);
      if (res.landmarks && res.landmarks.length > 0) {
        return res.landmarks as NormalizedLandmark[][];
      }
    } catch {
      // Transient video timestamp edge case
    }
    return [];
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

export function drawHandCanvas(
  canvas: HTMLCanvasElement,
  hands: NormalizedLandmark[][],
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
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, '#16202C');
    grad.addColorStop(1, '#203042');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
  }

  if (!hands || hands.length === 0) return;

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const strokeColor = inTargetPose
    ? accentColor
    : privacy === 'stick'
      ? 'rgba(232, 240, 248, 0.90)'
      : 'rgba(255, 255, 255, 0.72)';

  for (const hand of hands) {
    if (!hand || hand.length < 21) continue;

    // Mirror X coordinates to match mirrored webcam preview
    const pt = (idx: number) => ({
      x: (1 - hand[idx].x) * w,
      y: hand[idx].y * h
    });

    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = privacy === 'stick' ? 4.5 : 2.8;

    for (const [aIdx, bIdx] of HAND_CONNECTIONS) {
      const a = pt(aIdx);
      const b = pt(bIdx);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }

    for (let i = 0; i < 21; i++) {
      const p = pt(i);
      const isTip = FINGERTIP_INDICES.has(i);
      const isWrist = i === 0;
      ctx.beginPath();
      ctx.arc(p.x, p.y, isWrist ? 6 : isTip ? 5 : 3.2, 0, Math.PI * 2);
      ctx.fillStyle = isTip || isWrist ? (inTargetPose ? accentColor : '#FFFFFF') : 'rgba(255,255,255,0.85)';
      ctx.fill();
    }
  }

  ctx.restore();
}
