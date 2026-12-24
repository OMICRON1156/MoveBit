import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ExerciseFigureSvg } from '../components/ExerciseFigureSvg';
import { IconEye, IconPause, IconPlay, IconSkip } from '../components/Icons';
import { ProgressRing } from '../components/ProgressRing';
import { estimateKcal } from '../engine/analytics';
import { audioCoach } from '../engine/audioCoach';
import {
  StandingCalibrator,
  createExerciseEvaluator,
  createHandExerciseEvaluator,
  type EvaluationTick,
  type ExerciseEvaluator,
  type HandExerciseEvaluator
} from '../engine/exerciseEvaluators';
import { LocalHandEngine, drawHandCanvas } from '../engine/handDetector';
import { LocalPoseEngine, drawPoseCanvas } from '../engine/poseDetector';
import { planSessionExercises } from '../engine/sessionPlanner';
import { clearSharedVisionFileset } from '../engine/visionResolver';
import type {
  BodyPart,
  ExerciseTier,
  HistoryRecord,
  OverlayLaunchPayload,
  PrivacyMode,
  SettingsConfig
} from '../types/models';
import type { ResolvedExercise } from '../data/exerciseCatalog';
import { WorkoutDoneView, WorkoutEscModal, WorkoutRestModal } from './WorkoutDialogs';

interface OverlayWorkoutViewProps {
  settings: SettingsConfig;
  history: HistoryRecord[];
  accentColor: string;
}

type OverlayPhase = 'loading' | 'calibrate' | 'countdown' | 'active' | 'switching' | 'rest' | 'done';

const HOLD_GRACE_SEC = 1.2;

export const OverlayWorkoutView: React.FC<OverlayWorkoutViewProps> = ({ settings, history, accentColor }) => {
  const isManualCountdown = settings.cameraEnabled === false;
  const [payload, setPayload] = useState<OverlayLaunchPayload | null>(null);
  const [phase, setPhase] = useState<OverlayPhase>('loading');
  const [privacy, setPrivacy] = useState<PrivacyMode>(settings.defaultPrivacy);
  const muted = !settings.soundEnabled;
  const [paused, setPaused] = useState(false);
  const [cameraMode, setCameraMode] = useState<'camera' | 'fallback'>(isManualCountdown ? 'fallback' : 'camera');
  const [exIndex, setExIndex] = useState(0);
  const [stageIdx, setStageIdx] = useState<1 | 2>(1);
  const [switchingLeft, setSwitchingLeft] = useState(3);
  const [progressVal, setProgressVal] = useState(0); // reps or hold seconds
  const [restLeft, setRestLeft] = useState(settings.restBetweenSec);
  const [countdownNum, setCountdownNum] = useState(3);
  const [liveHint, setLiveHint] = useState(
    isManualCountdown ? '纯倒计时跟练，跟随示范节奏完成' : '正在准备本地识别引擎'
  );
  const [personMissing, setPersonMissing] = useState(false);
  const [escOpen, setEscOpen] = useState(false);
  const [nudgeDismissed, setNudgeDismissed] = useState(false);
  const [outroSec, setOutroSec] = useState(3);

  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const inferCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const inferCtxRef = useRef<CanvasRenderingContext2D | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const poseRef = useRef<LocalPoseEngine | null>(null);
  const handRef = useRef<LocalHandEngine | null>(null);
  const calibratorRef = useRef<StandingCalibrator>(new StandingCalibrator());
  const baselineRef = useRef<{ shoulderY?: number; shoulderWidth?: number }>({});
  const evaluatorRef = useRef<ExerciseEvaluator | null>(null);
  const handEvaluatorRef = useRef<HandExerciseEvaluator | null>(null);
  const rafRef = useRef<number>(0);
  const lastFrameMsRef = useRef<number>(0);

  // Session accumulation refs for accurate stats even on Early Finish
  const startedAtRef = useRef<number>(Date.now());
  const completedRepsRef = useRef<number>(0);
  const completedExNamesRef = useRef<string[]>([]);
  const partSecRef = useRef<Partial<Record<BodyPart, number>>>({});
  const kcalAccRef = useRef<number>(0);
  const progressRef = useRef<number>(0);
  const stageIdxRef = useRef<1 | 2>(1);
  const holdGraceRef = useRef<number>(0);
  const phaseRef = useRef<OverlayPhase>('loading');
  const pausedRef = useRef<boolean>(false);
  const mutedRef = useRef<boolean>(muted);
  const privacyRef = useRef<PrivacyMode>(privacy);
  const finishingRef = useRef<boolean>(false);
  const hudHoverCountRef = useRef<number>(0);

  const displayMode = settings.workoutDisplayMode || 'fullscreen';
  const isHudOnly = displayMode === 'hud-only';
  const isWindowed = displayMode === 'windowed';

  const syncHudMouse = useCallback(
    (forceInteractive: boolean) => {
      if (!isHudOnly) return;
      const shouldCapture = forceInteractive || hudHoverCountRef.current > 0;
      void window.movebit?.setOverlayMouseIgnore(!shouldCapture);
    },
    [isHudOnly]
  );

  const hudPointerProps = isHudOnly
    ? {
        onPointerEnter: () => {
          hudHoverCountRef.current += 1;
          syncHudMouse(escOpen);
        },
        onPointerLeave: () => {
          hudHoverCountRef.current = Math.max(0, hudHoverCountRef.current - 1);
          syncHudMouse(escOpen);
        }
      }
    : {};

  useEffect(() => {
    hudHoverCountRef.current = 0;
    syncHudMouse(escOpen);
  }, [phase, escOpen, syncHudMouse]);

  useEffect(() => {
    return () => {
      if (isHudOnly) {
        void window.movebit?.setOverlayMouseIgnore(false);
      }
    };
  }, [isHudOnly]);

  phaseRef.current = phase;
  pausedRef.current = paused;
  mutedRef.current = muted;
  privacyRef.current = privacy;
  stageIdxRef.current = stageIdx;

  useEffect(() => {
    audioCoach.setProfile(settings.soundProfile);
    audioCoach.warmup();
  }, [settings.soundProfile]);

  const [exercises, setExercises] = useState<ResolvedExercise[]>([]);

  useEffect(() => {
    window.movebit?.getOverlayPayload().then((p) => {
      const resolvedPayload: OverlayLaunchPayload = p || { tier: 'micro', snoozeStreak: 0, autoStarted: false };
      setPayload(resolvedPayload);
      setExercises(planSessionExercises(resolvedPayload.tier, settings, history, resolvedPayload.customExerciseIds));
    });
    // Lock planned exercise sequence once per overlay session launch
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const currentEx = exercises[exIndex] || exercises[0];
  const isTimedMode = cameraMode === 'fallback';
  const effectiveTarget = currentEx ? (isTimedMode ? currentEx.countdownSec : currentEx.target) : 1;
  const isHoldOrCountdown = Boolean(currentEx && (isTimedMode || currentEx.mode === 'hold'));
  const hasSplit = Boolean(currentEx?.splitStages && effectiveTarget >= 2);
  const halfTarget = hasSplit && currentEx ? Math.max(1, Math.round(effectiveTarget / 2)) : effectiveTarget;

  const attachStreamToVideo = useCallback(async () => {
    const video = videoRef.current;
    const stream = streamRef.current;
    if (!video || !stream) return;
    if (video.srcObject !== stream) {
      video.srcObject = stream;
    }
    if (video.paused) {
      try {
        await video.play();
      } catch {
        // Retry cleanly on next render or animation frame
      }
    }
  }, []);

  const releaseCamera = useCallback(() => {
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    rafRef.current = 0;
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    if (inferCanvasRef.current) {
      inferCanvasRef.current.width = 0;
      inferCanvasRef.current.height = 0;
      inferCanvasRef.current = null;
    }
    inferCtxRef.current = null;
    poseRef.current?.dispose();
    poseRef.current = null;
    handRef.current?.dispose();
    handRef.current = null;
    clearSharedVisionFileset();
    audioCoach.stopSpeech();
  }, []);

  // Release shared 3D studio pool only when the overlay window truly unmounts
  useEffect(() => {
    return () => {
      void import('../components/three3d/mascotStudio/mascotStudioPool').then((m) =>
        m.disposeSharedMascotPool()
      );
    };
  }, []);

  const commitFinish = useCallback(
    async (status: 'done' | 'partial') => {
      if (finishingRef.current || !payload) return;
      finishingRef.current = true;
      releaseCamera();
      const durationSec = Math.max(1, Math.round((Date.now() - startedAtRef.current) / 1000));
      const summaryNames =
        completedExNamesRef.current.length > 0
          ? [...new Set(completedExNamesRef.current)].slice(0, 4).join(' / ')
          : currentEx?.name || '舒展练习';
      await window.movebit?.finishOverlaySession({
        tier: payload.tier,
        status,
        title: payload.tier === 'macro' ? '站立锻炼' : '轻放松',
        detail: status === 'partial' ? `提前结束，已完成 ${summaryNames}` : summaryNames,
        durationSec,
        completedReps: Math.round(completedRepsRef.current),
        estimatedKcal: Math.max(1, Math.round(kcalAccRef.current)),
        bodyParts: partSecRef.current
      });
    },
    [payload, currentEx, releaseCamera]
  );

  const startExerciseAt = useCallback(
    (idx: number) => {
      const targetEx = exercises[idx];
      if (!targetEx) return;
      setExIndex(idx);
      stageIdxRef.current = 1;
      setStageIdx(1);
      progressRef.current = 0;
      holdGraceRef.current = 0;
      setProgressVal(0);
      setPersonMissing(false);
      setLiveHint(targetEx.cue);
      if (isManualCountdown) {
        evaluatorRef.current = null;
        handEvaluatorRef.current = null;
      } else if (targetEx.trackingMode === 'hand') {
        evaluatorRef.current = null;
        handEvaluatorRef.current = createHandExerciseEvaluator(targetEx.id, settings.strictness);
      } else {
        handEvaluatorRef.current = null;
        evaluatorRef.current = createExerciseEvaluator(
          targetEx.id,
          settings.strictness,
          settings.silentJumpMode,
          baselineRef.current
        );
      }
      setPhase('active');
      if (!isManualCountdown) {
        void attachStreamToVideo();
      }
      audioCoach.playStartCue(!mutedRef.current, settings.soundProfile);
      audioCoach.speak(`开始，${targetEx.name}`, !mutedRef.current && settings.voiceEnabled);
    },
    [exercises, isManualCountdown, settings.strictness, settings.silentJumpMode, settings.voiceEnabled, settings.soundProfile, attachStreamToVideo]
  );

  // Advance to next exercise or finish
  const advanceExercise = useCallback(
    (completedNaturally = true) => {
      if (!currentEx) return;
      completedExNamesRef.current.push(currentEx.name);
      if (exIndex + 1 >= exercises.length) {
        releaseCamera();
        audioCoach.playCompleteChord(!mutedRef.current, settings.soundProfile);
        audioCoach.speak('本次运动全部完成，干得漂亮', !mutedRef.current && settings.voiceEnabled);
        setPhase('done');
        return;
      }
      if (canvasRef.current) {
        const ctx = canvasRef.current.getContext('2d');
        ctx?.clearRect(0, 0, canvasRef.current.width, canvasRef.current.height);
      }
      if (completedNaturally) {
        audioCoach.playExerciseComplete(!mutedRef.current, settings.soundProfile);
      } else {
        audioCoach.playTransition(!mutedRef.current, settings.soundProfile);
      }
      if (settings.restBetweenSec <= 0) {
        startExerciseAt(exIndex + 1);
        return;
      }
      const nextEx = exercises[exIndex + 1];
      audioCoach.speak(`休息一下，下一个动作，${nextEx.name}`, !mutedRef.current && settings.voiceEnabled);
      setRestLeft(settings.restBetweenSec);
      setPhase('rest');
    },
    [currentEx, exIndex, exercises, releaseCamera, settings.restBetweenSec, settings.soundProfile, settings.voiceEnabled, startExerciseAt]
  );

  const beginSwitchStage = useCallback(() => {
    if (!currentEx?.splitStages) return;
    holdGraceRef.current = 0;
    setSwitchingLeft(currentEx.splitStages.transitionSec);
    setLiveHint(currentEx.splitStages.switchPrompt);
    audioCoach.playTransition(!mutedRef.current, settings.soundProfile);
    audioCoach.speak(currentEx.splitStages.switchVoice, !mutedRef.current && settings.voiceEnabled);
    setPhase('switching');
  }, [currentEx, settings.soundProfile, settings.voiceEnabled]);

  const enterSecondStage = useCallback(() => {
    if (!currentEx?.splitStages) return;
    stageIdxRef.current = 2;
    setStageIdx(2);
    holdGraceRef.current = 0;
    evaluatorRef.current?.reset();
    handEvaluatorRef.current?.reset();
    setPersonMissing(false);
    setLiveHint(`开始${currentEx.splitStages.secondLabel}`);
    setPhase('active');
    void attachStreamToVideo();
    audioCoach.playStartCue(!mutedRef.current, settings.soundProfile);
  }, [currentEx, settings.soundProfile, attachStreamToVideo]);

  // Ensure live MediaStream remains attached and playing across every phase/exercise transition
  useEffect(() => {
    if (cameraMode !== 'camera' || phase === 'done') return;
    void attachStreamToVideo();
  }, [cameraMode, phase, exIndex, stageIdx, attachStreamToVideo]);

  // Initialize Camera + Local Offline MediaPipe Pose / Hand Engines
  useEffect(() => {
    if (!payload || exercises.length === 0) return;
    let cancelled = false;
    startedAtRef.current = Date.now();

    const boot = async () => {
      if (isManualCountdown) {
        setCameraMode('fallback');
        startExerciseAt(0);
        return;
      }
      try {
        // Request native 16:9 720p across all modes so macOS AVFoundation never synthesizes
        // a cropped visibleRect vs coded-size mismatch or falls back to a narrow 4:3 sensor crop.
        const idealW = 1280;
        const idealH = 720;
        const constraints: MediaStreamConstraints = {
          video: settings.cameraId
            ? { deviceId: { exact: settings.cameraId }, width: { ideal: idealW }, height: { ideal: idealH } }
            : { facingMode: 'user', width: { ideal: idealW }, height: { ideal: idealH } },
          audio: false
        };
        const stream = await navigator.mediaDevices.getUserMedia(constraints);
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }

        const assets = await window.movebit?.getAssetPaths();
        if (!assets) throw new Error('Missing asset paths');

        // Load Pose engine if any exercise uses pose OR needs occluded-friendly seated presence fallback (e.g. desk hand arch)
        const needsPose = exercises.some((e) => e.trackingMode !== 'hand' || e.occludedFriendly);
        const needsHand = exercises.some((e) => e.trackingMode === 'hand');

        if (needsPose) {
          const engine = new LocalPoseEngine();
          await engine.init(assets.wasmUrl, assets.modelUrl);
          if (cancelled) {
            engine.dispose();
            return;
          }
          poseRef.current = engine;
        }

        if (needsHand) {
          const hEngine = new LocalHandEngine();
          await hEngine.init(assets.wasmUrl, assets.handModelUrl);
          if (cancelled) {
            hEngine.dispose();
            return;
          }
          handRef.current = hEngine;
        }

        setCameraMode('camera');

        const needsStandingCalib = exercises[0]?.requiresStanding;
        if (needsStandingCalib) {
          calibratorRef.current.reset();
          setLiveHint('退后半步，让头部与双肩完整入镜');
          setPhase('calibrate');
        } else {
          startExerciseAt(0);
        }
      } catch {
        if (cancelled) return;
        if (settings.noCamFallback) {
          setCameraMode('fallback');
          setLiveHint('摄像头不可用，已自动切换为倒计时跟练模式');
          startExerciseAt(0);
        } else {
          setLiveHint('未检测到可用摄像头，请检查连接或开启无镜头兜底');
          setPhase('active');
        }
      }
    };

    void boot();
    return () => {
      cancelled = true;
      releaseCamera();
    };
  }, [payload, exercises.length]); // eslint-disable-line react-hooks/exhaustive-deps

  // Real-time Pose / Hand Inference Loop (capped at ~20 FPS + unchanged video frame skip)
  useEffect(() => {
    if (cameraMode !== 'camera' || (phase !== 'calibrate' && phase !== 'active')) return;
    lastFrameMsRef.current = performance.now();
    let lastVideoTime = -1;

    const loop = (nowMs: number) => {
      rafRef.current = requestAnimationFrame(loop);
      if (nowMs - lastFrameMsRef.current < 48) return;

      const video = videoRef.current;
      const canvas = canvasRef.current;
      const isHandMode = currentEx?.trackingMode === 'hand' && phaseRef.current === 'active';
      const poseEngine = poseRef.current;
      const handEngine = handRef.current;
      if (!video || !canvas || (isHandMode ? !handEngine : !poseEngine)) return;

      // Self-heal stream attachment if video node was refreshed or paused
      if (streamRef.current && video.srcObject !== streamRef.current) {
        video.srcObject = streamRef.current;
        void video.play().catch(() => {});
        return;
      }
      if (video.paused && streamRef.current) {
        void video.play().catch(() => {});
      }
      if (video.readyState < 2 || video.currentTime === lastVideoTime) return;
      lastVideoTime = video.currentTime;

      const dtSec = Math.min(0.15, Math.max(0.016, (nowMs - lastFrameMsRef.current) / 1000));
      lastFrameMsRef.current = nowMs;

      if (
        video.videoWidth > 0 &&
        video.videoHeight > 0 &&
        (canvas.width !== video.videoWidth || canvas.height !== video.videoHeight)
      ) {
        canvas.width = video.videoWidth;
        canvas.height = video.videoHeight;
      }

      // Draw the visible video frame into a clean offscreen 2D canvas before MediaPipe inference.
      // Passing HTMLVideoElement directly into MediaPipe's WebGL texImage2D on macOS can read a
      // sub-rectangle of the larger hardware CVPixelBuffer (codedSize vs visibleRect mismatch),
      // shifting landmarks ~1.33x off-screen and creating blind spots on the left/bottom edges.
      let detectSource: HTMLVideoElement | HTMLCanvasElement = video;
      if (video.videoWidth > 0 && video.videoHeight > 0) {
        let inferCanvas = inferCanvasRef.current;
        let inferCtx = inferCtxRef.current;
        if (!inferCanvas) {
          inferCanvas = document.createElement('canvas');
          inferCanvasRef.current = inferCanvas;
          inferCtx = inferCanvas.getContext('2d', { alpha: false });
          inferCtxRef.current = inferCtx;
        }
        const inferScale = video.videoWidth > 640 ? 640 / video.videoWidth : 1;
        const iw = Math.max(2, Math.round(video.videoWidth * inferScale));
        const ih = Math.max(2, Math.round(video.videoHeight * inferScale));
        if (inferCanvas.width !== iw || inferCanvas.height !== ih) {
          inferCanvas.width = iw;
          inferCanvas.height = ih;
        }
        if (inferCtx) {
          inferCtx.drawImage(video, 0, 0, iw, ih);
          detectSource = inferCanvas;
        }
      }

      if (phaseRef.current === 'calibrate' && poseEngine) {
        const landmarks = poseEngine.detectVideo(detectSource, nowMs);
        const calib = calibratorRef.current.update(landmarks, dtSec);
        drawPoseCanvas(canvas, landmarks, privacyRef.current, accentColor, calib.ready);
        setLiveHint(calib.message);
        if (calib.ready) {
          baselineRef.current = {
            shoulderY: calib.baselineShoulderY,
            shoulderWidth: calib.baselineShoulderWidth
          };
          setCountdownNum(3);
          setPhase('countdown');
        }
        return;
      }

      if (phaseRef.current === 'active' && currentEx) {
        let tick: EvaluationTick | null = null;
        if (isHandMode && handEngine && handEvaluatorRef.current) {
          const hands = handEngine.detectVideo(detectSource, nowMs);
          if (pausedRef.current) {
            drawHandCanvas(canvas, hands, privacyRef.current, accentColor, false);
            return;
          }
          if (hands.length === 0 && currentEx.occludedFriendly && poseEngine) {
            // Desk-occluded hand stretch (e.g. 空掌找掌弓): if user is seated steadily in frame, advance stretch smoothly
            const poseLm = poseEngine.detectVideo(detectSource, nowMs);
            const seatedInFrame = Boolean(poseLm && poseLm.length >= 17 && (poseLm[0].visibility ?? 1) >= 0.3);
            drawPoseCanvas(canvas, poseLm, privacyRef.current, accentColor, seatedInFrame);
            tick = seatedInFrame
              ? {
                  personPresent: true,
                  repDelta: 0,
                  holdDeltaSec: dtSec,
                  inTargetPose: true,
                  hint: '双手平放桌面，感受掌心与指节轻提上拱保持'
                }
              : {
                  personPresent: false,
                  repDelta: 0,
                  holdDeltaSec: 0,
                  inTargetPose: false,
                  hint: '未检测到身影，坐回镜头前自动继续'
                };
          } else {
            tick = handEvaluatorRef.current.update(hands, dtSec);
            drawHandCanvas(canvas, hands, privacyRef.current, accentColor, tick.inTargetPose);
          }
        } else if (poseEngine && evaluatorRef.current) {
          const landmarks = poseEngine.detectVideo(detectSource, nowMs);
          if (pausedRef.current) {
            drawPoseCanvas(canvas, landmarks, privacyRef.current, accentColor, false);
            return;
          }
          tick = evaluatorRef.current.update(landmarks, dtSec);
          drawPoseCanvas(canvas, landmarks, privacyRef.current, accentColor, tick.inTargetPose);
        }

        if (!tick) return;
        setPersonMissing(!tick.personPresent);
        setLiveHint(tick.hint);

        if (tick.personPresent) {
          partSecRef.current[currentEx.part] = (partSecRef.current[currentEx.part] || 0) + dtSec;
          kcalAccRef.current += (currentEx.met * settings.weightKg * dtSec) / 3600;
        }

        const splitActive = Boolean(currentEx.splitStages && currentEx.target >= 2);
        const stageCap = splitActive && stageIdxRef.current === 1 ? Math.max(1, Math.round(currentEx.target / 2)) : currentEx.target;

        if (currentEx.mode === 'reps' && tick.repDelta > 0) {
          const nextCount = Math.min(stageCap, progressRef.current + tick.repDelta);
          progressRef.current = nextCount;
          completedRepsRef.current += tick.repDelta;
          setProgressVal(nextCount);
          if (nextCount >= currentEx.target) {
            advanceExercise(true);
          } else if (splitActive && stageIdxRef.current === 1 && nextCount >= stageCap) {
            beginSwitchStage();
          } else {
            audioCoach.playRepDing(!mutedRef.current, nextCount / currentEx.target, settings.soundProfile);
            const leftToStage = stageCap - nextCount;
            if (leftToStage === 3 && currentEx.target >= 8) {
              audioCoach.speak('还剩 3 次', !mutedRef.current && settings.voiceEnabled);
            }
          }
        } else if (currentEx.mode === 'hold') {
          // 1.2s anti-jitter grace buffer so micro-sways never make stretch timers stutter
          let effectiveHoldDelta = 0;
          if (!tick.personPresent) {
            holdGraceRef.current = 0;
          } else if (tick.inTargetPose && tick.holdDeltaSec > 0) {
            holdGraceRef.current = HOLD_GRACE_SEC;
            effectiveHoldDelta = tick.holdDeltaSec;
          } else if (holdGraceRef.current > 0) {
            holdGraceRef.current = Math.max(0, holdGraceRef.current - dtSec);
            effectiveHoldDelta = dtSec;
          }

          if (effectiveHoldDelta > 0) {
            const prevFloor = Math.floor(progressRef.current);
            const nextHold = Math.min(stageCap, progressRef.current + effectiveHoldDelta);
            progressRef.current = nextHold;
            const nextFloor = Math.floor(nextHold);

            if (nextHold >= currentEx.target) {
              completedRepsRef.current += Math.max(0, currentEx.target - prevFloor);
              setProgressVal(currentEx.target);
              advanceExercise(true);
            } else if (splitActive && stageIdxRef.current === 1 && nextHold >= stageCap) {
              completedRepsRef.current += Math.max(0, stageCap - prevFloor);
              setProgressVal(stageCap);
              beginSwitchStage();
            } else if (nextFloor !== prevFloor) {
              completedRepsRef.current += 1;
              setProgressVal(nextFloor);
              const remainingInStage = stageCap - nextFloor;
              if (remainingInStage <= 3 && remainingInStage >= 1) {
                audioCoach.playTick(!mutedRef.current, remainingInStage);
              } else if (nextFloor % 5 === 0) {
                audioCoach.playTick(!mutedRef.current);
              }
            }
          }
        }
      }
    };

    rafRef.current = requestAnimationFrame(loop);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [
    cameraMode,
    phase,
    currentEx,
    accentColor,
    settings.weightKg,
    settings.soundProfile,
    settings.voiceEnabled,
    advanceExercise,
    beginSwitchStage
  ]);

  // Pure Countdown & No-Camera Fallback Loop (1s crisp tick for all 31 exercises, respects bilateral split switching)
  useEffect(() => {
    if (cameraMode !== 'fallback' || phase !== 'active' || !currentEx) return;
    const totalSec = Math.max(1, currentEx.countdownSec);
    const splitActive = Boolean(currentEx.splitStages && totalSec >= 2);
    const stageCap = splitActive && stageIdx === 1 ? Math.max(1, Math.round(totalSec / 2)) : totalSec;
    const repsPerSec = currentEx.mode === 'hold' ? 1 : currentEx.target / totalSec;

    const id = window.setInterval(() => {
      if (pausedRef.current) return;
      partSecRef.current[currentEx.part] = (partSecRef.current[currentEx.part] || 0) + 1;
      kcalAccRef.current += (currentEx.met * settings.weightKg) / 3600;
      const next = Math.min(stageCap, progressRef.current + 1);
      const gainedSec = Math.max(0, next - progressRef.current);
      progressRef.current = next;
      completedRepsRef.current += gainedSec * repsPerSec;
      setProgressVal(next);
      if (next >= totalSec) {
        window.clearInterval(id);
        advanceExercise(true);
      } else if (splitActive && stageIdxRef.current === 1 && next >= stageCap) {
        window.clearInterval(id);
        beginSwitchStage();
      } else {
        const rem = stageCap - next;
        if (rem <= 3 && rem >= 1) {
          audioCoach.playTick(!mutedRef.current, rem);
        } else if (next % 10 === 0) {
          audioCoach.playTick(!mutedRef.current);
        }
      }
    }, 1000);
    return () => window.clearInterval(id);
  }, [cameraMode, phase, currentEx, stageIdx, settings.weightKg, advanceExercise, beginSwitchStage]);

  // Bilateral / Directional Side-Switch Buffer Countdown (e.g. 3s to switch left -> right calmly)
  useEffect(() => {
    if (phase !== 'switching') return;
    const id = window.setInterval(() => {
      setSwitchingLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(id);
          enterSecondStage();
          return 0;
        }
        const next = prev - 1;
        audioCoach.playTick(!mutedRef.current, next);
        return next;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [phase, enterSecondStage]);

  // Standing 3-2-1 Auto Countdown after Calibration
  useEffect(() => {
    if (phase !== 'countdown') return;
    audioCoach.playTick(!mutedRef.current, countdownNum);
    if (countdownNum <= 1) {
      const t = window.setTimeout(() => startExerciseAt(0), 700);
      return () => window.clearTimeout(t);
    }
    const t = window.setTimeout(() => setCountdownNum((n) => n - 1), 800);
    return () => window.clearTimeout(t);
  }, [phase, countdownNum, startExerciseAt]);

  // Rest Transition Countdown
  useEffect(() => {
    if (phase !== 'rest') return;
    const id = window.setInterval(() => {
      setRestLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(id);
          startExerciseAt(exIndex + 1);
          return 0;
        }
        const next = prev - 1;
        if (next <= 3 && next >= 1) {
          audioCoach.playTick(!mutedRef.current, next);
        }
        return next;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [phase, exIndex, startExerciseAt]);

  // 3-Second Warm Celebration Auto-Close
  useEffect(() => {
    if (phase !== 'done') return;
    setOutroSec(3);
    const id = window.setInterval(() => {
      setOutroSec((prev) => {
        if (prev <= 1) {
          window.clearInterval(id);
          void commitFinish('done');
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [phase, commitFinish]);

  // Keyboard shortcuts: Esc -> Safe Confirm Modal, Space -> Pause/Resume
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        if (phaseRef.current === 'done') {
          void commitFinish('done');
        } else {
          setEscOpen((o) => !o);
        }
      } else if (e.code === 'Space' && phaseRef.current === 'active') {
        e.preventDefault();
        setPaused((p) => !p);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [commitFinish]);

  const handleManualIncrement = () => {
    if (!currentEx) return;
    if (phase === 'calibrate' || phase === 'countdown') {
      startExerciseAt(0);
      return;
    }
    if (phase === 'switching') {
      enterSecondStage();
      return;
    }
    const splitActive = Boolean(currentEx.splitStages && effectiveTarget >= 2);
    const stageCap = splitActive && stageIdx === 1 ? halfTarget : effectiveTarget;
    const step = isHoldOrCountdown ? 5 : 1;
    const next = Math.min(stageCap, progressRef.current + step);
    const gained = Math.max(0, next - progressRef.current);
    progressRef.current = next;
    const repGain = isTimedMode && currentEx.mode === 'reps'
      ? gained * (currentEx.target / Math.max(1, currentEx.countdownSec))
      : gained;
    completedRepsRef.current += repGain;
    partSecRef.current[currentEx.part] = (partSecRef.current[currentEx.part] || 0) + Math.max(2, gained);
    kcalAccRef.current += estimateKcal(currentEx.met, settings.weightKg, Math.max(2, gained)) || 0.2;
    setProgressVal(next);
    if (next >= effectiveTarget) {
      advanceExercise(true);
    } else if (splitActive && stageIdx === 1 && next >= stageCap) {
      beginSwitchStage();
    } else {
      audioCoach.playRepDing(!mutedRef.current, next / Math.max(1, effectiveTarget), settings.soundProfile);
    }
  };

  const handleSnooze = () => {
    const tier: ExerciseTier = payload?.tier || 'micro';
    releaseCamera();
    void window.movebit?.snoozeOverlaySession(tier, settings.defaultSnooze);
  };

  const handleSkip = () => {
    const tier: ExerciseTier = payload?.tier || 'micro';
    releaseCamera();
    void window.movebit?.skipOverlaySession(tier);
  };

  const cyclePrivacy = () => {
    const order: PrivacyMode[] = ['live', 'blur', 'stick'];
    setPrivacy(order[(order.indexOf(privacy) + 1) % order.length]);
  };

  const privacyLabel = privacy === 'live' ? '真实镜像' : privacy === 'blur' ? '隐私虚化' : '火柴人模式';
  const showNudge =
    !nudgeDismissed &&
    payload &&
    settings.nudgeAfterSnoozes > 0 &&
    payload.snoozeStreak >= settings.nudgeAfterSnoozes;

  if (!payload || !currentEx) {
    if (isHudOnly) {
      return (
        <div className="hud-stage hud-mode-only">
          <div className="hud-center-stage">
            <div
              className="hud-pill"
              data-g2="18"
              data-g2-stroke="rgba(255, 255, 255, 0.14)"
              style={{ padding: '10px 20px', fontSize: 13 }}
              {...hudPointerProps}
            >
              正在准备运动引导
            </div>
          </div>
        </div>
      );
    }
    return (
      <div className="acrylic-overlay-shell">
        <div className="f-card" data-g2="18" data-g2-stroke="var(--stroke-card)">
          正在准备运动流程
        </div>
      </div>
    );
  }

  // COMPLETION CELEBRATION CARD (3s AUTO CLOSE)
  if (phase === 'done') {
    const elapsedMin = Math.max(1, Math.round((Date.now() - startedAtRef.current) / 60000));
    return (
      <WorkoutDoneView
        isHudOnly={isHudOnly}
        elapsedMin={elapsedMin}
        completedSets={completedExNamesRef.current.length || 1}
        outroSec={outroSec}
        hudPointerProps={hudPointerProps}
        onFinish={() => void commitFinish('done')}
      />
    );
  }

  // Compute progress ring percentage + countdown vs rep labels cleanly
  const stageTotal = hasSplit
    ? stageIdx === 1
      ? halfTarget
      : Math.max(1, effectiveTarget - halfTarget)
    : Math.max(1, effectiveTarget);
  const stageDone = hasSplit
    ? stageIdx === 1
      ? Math.min(halfTarget, progressVal)
      : Math.max(0, progressVal - halfTarget)
    : progressVal;

  const pct = isHoldOrCountdown
    ? Math.round((stageDone / stageTotal) * 100)
    : Math.round((progressVal / Math.max(1, effectiveTarget)) * 100);

  const activeStageLabel = hasSplit && currentEx.splitStages
    ? stageIdx === 1
      ? currentEx.splitStages.firstLabel
      : currentEx.splitStages.secondLabel
    : null;

  const ringLabel = isHoldOrCountdown
    ? `${Math.max(0, Math.ceil(stageTotal - stageDone))}s`
    : `${Math.floor(progressVal)}/${effectiveTarget}`;

  const ringSublabel = isHoldOrCountdown
    ? activeStageLabel || (isTimedMode ? '剩余倒计时' : '剩余拉伸')
    : activeStageLabel || currentEx.unit;

  const demoPhaseRange: [number, number] | undefined =
    hasSplit && currentEx.splitStages?.phaseSync
      ? stageIdx === 1 && phase !== 'switching'
        ? [0, 0.5]
        : [0.5, 1]
      : undefined;

  const privacyStageClass =
    privacy === 'blur' ? 'hud-privacy-blur' : privacy === 'stick' ? 'hud-privacy-stick' : '';
  const modeStageClass = isHudOnly ? 'hud-mode-only' : isWindowed ? 'hud-mode-windowed' : '';
  const isResting = phase === 'rest';
  const isSwitching = phase === 'switching';
  const hasNext = exIndex + 1 < exercises.length;
  const nextEx = exercises[exIndex + 1] || currentEx;

  return (
    <div
      className={`hud-stage ${modeStageClass} ${privacyStageClass} ${
        cameraMode === 'fallback' ? 'hud-mode-fallback' : ''
      } ${isResting ? 'hud-resting' : ''}`}
    >
      {isWindowed && <div className="hud-window-dragbar" aria-hidden="true" />}

      {/* LIVE CAMERA & 1:1 ALIGNED SKELETON LAYER (SILENTLY ACTIVE IN HUD-ONLY MODE) */}
      <video ref={videoRef} className="hud-cam-video" playsInline muted />
      <canvas ref={canvasRef} className="hud-cam-canvas" />

      {!isHudOnly && cameraMode === 'fallback' && !isResting && !isSwitching && (
        <div className="hud-fallback-backdrop">
          <div style={{ width: 296, maxWidth: '68vw' }}>
            <ExerciseFigureSvg
              exerciseId={currentEx.id}
              height={252}
              phaseRange={demoPhaseRange}
              g2Radius="16"
              g2Stroke="rgba(255, 255, 255, 0.12)"
            />
          </div>
          <div style={{ marginTop: 12, fontSize: 13.5, color: 'var(--text-secondary)' }}>
            {isManualCountdown ? '纯倒计时跟练模式' : '无镜头自动切换为倒计时跟练'}
          </div>
        </div>
      )}

      {!isHudOnly && <div className="hud-scrim" />}

      {/* CENTER TRANSITORY STAGES: REST / SIDE-SWITCH / CALIBRATION / 3-2-1 COUNTDOWN / PAUSE */}
      {isResting && (
        <WorkoutRestModal
          restLeft={restLeft}
          nextEx={nextEx}
          nextIndexLabel={`${exIndex + 2} / ${exercises.length}`}
          hudPointerProps={hudPointerProps}
          onExtendRest={() => setRestLeft((s) => s + 10)}
          onStartNext={() => startExerciseAt(exIndex + 1)}
        />
      )}

      {!isResting && isSwitching && currentEx.splitStages && (
        <div className="hud-center-stage" style={{ zIndex: 20 }}>
          <div
            className="hud-glass hud-switch-card"
            data-g2="20"
            data-g2-stroke="rgba(255, 255, 255, 0.18)"
            {...hudPointerProps}
          >
            <span className="chip chip-accent" data-g2="10" style={{ marginBottom: 8 }}>
              换边缓冲
            </span>
            <div style={{ fontSize: 17, fontWeight: 700, marginBottom: 6 }}>
              {currentEx.splitStages.switchPrompt}
            </div>
            <div
              key={switchingLeft}
              className="countdown-pop"
              style={{ fontSize: 34, fontWeight: 800, fontVariantNumeric: 'tabular-nums', color: 'var(--accent)', marginBottom: 12 }}
            >
              {switchingLeft}s
            </div>
            <button
              type="button"
              className="hud-btn hud-btn-pill hud-btn-primary"
              data-g2="14"
              onClick={enterSecondStage}
            >
              我已换好，立刻继续
            </button>
          </div>
        </div>
      )}

      {!isResting && phase === 'calibrate' && (
        <div className="hud-center-stage">
          <div
            className="hud-calibrate-box"
            data-g2="18"
            data-g2-stroke="rgba(255, 255, 255, 0.56)"
            data-g2-dash="6 5"
            data-g2-sw="1.5"
            {...hudPointerProps}
          >
            <div style={{ fontSize: 16, fontWeight: 700, marginBottom: 6 }}>退后半步，让头部与双肩完整入镜</div>
            <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', marginBottom: 14 }}>{liveHint}</div>
            <button
              type="button"
              className="hud-btn hud-btn-pill hud-btn-primary"
              data-g2="14"
              onClick={() => startExerciseAt(0)}
            >
              跳过校准直接开始
            </button>
          </div>
        </div>
      )}

      {!isResting && phase === 'countdown' && (
        <div className="hud-center-stage">
          <div
            key={countdownNum}
            className="countdown-pop"
            style={{
              fontSize: 76,
              fontWeight: 700,
              fontVariantNumeric: 'tabular-nums',
              color: '#FFFFFF',
              textShadow: '0 4px 24px rgba(0,0,0,0.55)'
            }}
          >
            {countdownNum}
          </div>
        </div>
      )}

      {!isResting && (paused || personMissing) && phase === 'active' && (
        <div className="hud-center-stage">
          <div
            className="hud-pill"
            data-g2="18"
            data-g2-stroke="rgba(255, 255, 255, 0.14)"
            style={{ padding: '9px 20px', fontSize: 13.5, fontWeight: 500 }}
          >
            {paused
              ? '已暂停，按空格继续'
              : currentEx.trackingMode === 'hand' && !currentEx.occludedFriendly
                ? '请将手部举入镜头画面中央'
                : '已自动暂停，回到镜头后继续'}
          </div>
        </div>
      )}

      {/* RIGHT-WING TWIN PODS HUD (TOP-RIGHT CONTROL+PROGRESS / BOTTOM-RIGHT IDENTITY+3D DEMO) */}
      {!isResting && (
        <div className="hud-layer">
          <div className="hud-right-rail">
            {/* TOP-RIGHT POD: LIVE STATUS + PROGRESS RING + PLAYBACK CONTROLS */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }} {...hudPointerProps}>
              <div
                className="hud-glass hud-pod-top"
                data-g2="20"
                data-g2-stroke="rgba(255, 255, 255, 0.16)"
              >
                <div className="hud-pod-status-row">
                  <span className="hud-pod-status">
                    <span className="hud-live-dot" />
                    <span>
                      {cameraMode === 'camera'
                        ? isHudOnly
                          ? currentEx.trackingMode === 'hand'
                            ? '后台手势识别'
                            : '后台识别中'
                          : currentEx.trackingMode === 'hand'
                            ? '手势识别中'
                            : '本地识别中'
                        : isManualCountdown
                          ? '纯倒计时跟练'
                          : '倒计时跟练'}
                    </span>
                  </span>
                  {cameraMode === 'camera' && !isHudOnly && (
                    <button
                      type="button"
                      className="hud-btn hud-btn-compact"
                      data-g2="10"
                      data-g2-stroke="rgba(255, 255, 255, 0.12)"
                      onClick={cyclePrivacy}
                    >
                      <IconEye size={13} />
                      <span>{privacyLabel}</span>
                    </button>
                  )}
                </div>

                <div className="hud-pod-mid">
                  <ProgressRing
                    percent={pct}
                    size={72}
                    stroke={6}
                    label={ringLabel}
                    sublabel={ringSublabel}
                  />
                  <div className="hud-pod-hint-col">
                    <div className="hud-pod-hint">{liveHint}</div>
                    <button
                      type="button"
                      className="hud-btn hud-btn-soft"
                      data-g2="11"
                      data-g2-stroke="rgba(255, 255, 255, 0.12)"
                      onClick={handleManualIncrement}
                    >
                      {isTimedMode ? '快进 5 秒' : currentEx.mode === 'hold' ? '手动 +5 秒' : '手动 +1'}
                    </button>
                  </div>
                </div>

                <div className="hud-pod-actions">
                  <button
                    type="button"
                    className="hud-btn"
                    data-g2="11"
                    onClick={() => setPaused((p) => !p)}
                  >
                    {paused ? <IconPlay size={13} /> : <IconPause size={13} />}
                    <span>{paused ? '继续' : '暂停'}</span>
                  </button>
                  <button
                    type="button"
                    className="hud-btn"
                    data-g2="11"
                    onClick={() => advanceExercise(false)}
                  >
                    <IconSkip size={13} />
                    <span>换动作</span>
                  </button>
                  <button
                    type="button"
                    className="hud-btn"
                    data-g2="11"
                    onClick={handleSnooze}
                  >
                    稍后 {settings.defaultSnooze} 分
                  </button>
                  <button
                    type="button"
                    className="hud-btn hud-btn-primary"
                    data-g2="11"
                    onClick={() => void commitFinish('partial')}
                  >
                    结束
                  </button>
                </div>
              </div>

              {showNudge && (
                <div
                  className="hud-nudge-card"
                  data-g2="14"
                  data-g2-stroke="color-mix(in srgb, var(--accent-2) 42%, transparent)"
                >
                  <span>已连续推迟 {payload.snoozeStreak} 次，活动片刻也能缓解疲劳。</span>
                  <button
                    type="button"
                    className="hud-btn hud-btn-compact"
                    data-g2="10"
                    data-g2-stroke="rgba(255, 255, 255, 0.14)"
                    onClick={() => setNudgeDismissed(true)}
                  >
                    知道了
                  </button>
                </div>
              )}
            </div>

            {/* BOTTOM-RIGHT POD: EXERCISE IDENTITY + 3D ACRYLIC DEMONSTRATOR */}
            <div
              className="hud-glass hud-pod-bot"
              data-g2="20"
              data-g2-stroke="rgba(255, 255, 255, 0.16)"
              {...hudPointerProps}
            >
              <div>
                <div className="hud-pod-head-row">
                  <span className={`chip ${payload.tier === 'macro' ? 'chip-warm' : 'chip-accent'}`} data-g2="9">
                    {payload.tier === 'macro' ? '站立锻炼' : '轻放松'} {exIndex + 1}/{exercises.length}
                  </span>
                  <span className="hud-pod-part">
                    {currentEx.part} /{' '}
                    {activeStageLabel
                      ? `${activeStageLabel} ${stageIdx}/2`
                      : isTimedMode
                        ? '倒计时跟练'
                        : currentEx.mode === 'reps'
                          ? '计次动作'
                          : '拉伸计时'}
                  </span>
                </div>
                <div className="hud-pod-title">{currentEx.name}</div>
              </div>

              <div className="hud-demo-box hud-pod-demo">
                <ExerciseFigureSvg
                  exerciseId={currentEx.id}
                  height="100%"
                  phaseRange={demoPhaseRange}
                  g2Radius="14"
                  g2Stroke="rgba(255, 255, 255, 0.10)"
                />
              </div>

              <div>
                <div className="hud-pod-cue">{currentEx.cue}</div>
                {hasNext && (
                  <div className="hud-pod-next">
                    <span style={{ flexShrink: 0 }}>下一组</span>
                    <strong>{nextEx.name}</strong>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ESC SAFE CONFIRMATION DIALOG */}
      {escOpen && (
        <WorkoutEscModal
          defaultSnooze={settings.defaultSnooze}
          onResume={() => setEscOpen(false)}
          onSnooze={handleSnooze}
          onFinishPartial={() => void commitFinish('partial')}
          onSkip={handleSkip}
        />
      )}
    </div>
  );
};
