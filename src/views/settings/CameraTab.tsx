import React, { useEffect, useRef, useState } from 'react';
import { ExerciseFigureSvg } from '../../components/ExerciseFigureSvg';
import { FluentSelect } from '../../components/FluentSelect';
import { SlidingSegment, type SegmentOption } from '../../components/SlidingSegment';
import { audioCoach } from '../../engine/audioCoach';
import type { SettingsConfig, SoundProfile, WorkoutDisplayMode } from '../../types/models';
import { SettingRow } from './SettingsControls';

type TrackingInputMode = 'camera' | 'countdown';

const TRACKING_INPUT_OPTIONS: SegmentOption<TrackingInputMode>[] = [
  { value: 'camera', label: '摄像头识别' },
  { value: 'countdown', label: '纯倒计时' }
];

const DISPLAY_MODE_OPTIONS: SegmentOption<WorkoutDisplayMode>[] = [
  { value: 'fullscreen', label: '全屏展示' },
  { value: 'windowed', label: '窗口化' },
  { value: 'hud-only', label: '单 HUD' }
];

const STRICTNESS_OPTIONS: SegmentOption<'gentle' | 'standard' | 'strict'>[] = [
  { value: 'gentle', label: '温和' },
  { value: 'standard', label: '标准' },
  { value: 'strict', label: '严格' }
];

const DISPLAY_MODE_DESC: Record<WorkoutDisplayMode, string> = {
  fullscreen: '全屏展示摄像头与边角 HUD 引导，专注完成本组运动',
  windowed: '独立浮动窗口展示运动引导，支持自由拖动与调整大小',
  'hud-only': '保持当前屏幕可见且可继续操作，仅在四周浮现小组件'
};

const COUNTDOWN_DISPLAY_MODE_DESC: Record<WorkoutDisplayMode, string> = {
  fullscreen: '全屏展示示范模型与倒计时引导，专注完成本组运动',
  windowed: '独立浮动窗口展示示范与倒计时，支持自由拖动与调整大小',
  'hud-only': '保持当前屏幕可见且可继续操作，仅在右侧浮现倒计时小组件'
};

const DISPLAY_MODE_TEST_LABEL: Record<WorkoutDisplayMode, string> = {
  fullscreen: '体验全屏展示',
  windowed: '体验窗口化展示',
  'hud-only': '体验单 HUD 展示'
};

interface CameraTabProps {
  settings: SettingsConfig;
  animClass: string;
  onUpdateSettings: (patch: Partial<SettingsConfig>) => void;
  onTestFullOverlay: () => void;
  onToast: (msg: string) => void;
}

export const CameraTab: React.FC<CameraTabProps> = ({
  settings,
  animClass,
  onUpdateSettings,
  onTestFullOverlay,
  onToast
}) => {
  const [cameras, setCameras] = useState<Array<{ value: string; label: string }>>([
    { value: '', label: '系统默认前置摄像头' }
  ]);
  const [previewOn, setPreviewOn] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const stopPreviewCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) videoRef.current.srcObject = null;
    setPreviewOn(false);
  };

  useEffect(() => {
    if (navigator.mediaDevices?.enumerateDevices) {
      navigator.mediaDevices
        .enumerateDevices()
        .then((devices) => {
          const vids = devices
            .filter((d) => d.kind === 'videoinput')
            .map((d, idx) => ({
              value: d.deviceId,
              label: d.label || `摄像头 ${idx + 1}`
            }));
          setCameras([{ value: '', label: '系统默认前置摄像头' }, ...vids]);
        })
        .catch(() => {});
    }
    return () => stopPreviewCamera();
  }, []);

  const toggleCameraPreview = async () => {
    if (previewOn) {
      stopPreviewCamera();
      return;
    }
    try {
      const constraints: MediaStreamConstraints = {
        video: settings.cameraId ? { deviceId: { exact: settings.cameraId } } : { facingMode: 'user' },
        audio: false
      };
      const stream = await navigator.mediaDevices.getUserMedia(constraints);
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setPreviewOn(true);
    } catch {
      onToast('无法开启摄像头，请检查连接或权限');
    }
  };

  const cameraEnabled = settings.cameraEnabled !== false;
  const trackingMode: TrackingInputMode = cameraEnabled ? 'camera' : 'countdown';
  const displayMode: WorkoutDisplayMode = settings.workoutDisplayMode || 'fullscreen';

  const handleTrackingModeChange = (mode: TrackingInputMode) => {
    const nextEnabled = mode === 'camera';
    if (!nextEnabled) stopPreviewCamera();
    onUpdateSettings({ cameraEnabled: nextEnabled });
  };

  return (
    <div key="pane-camera" className={`set-cam-cols ${animClass}`}>
      <div className="set-pane">
        <SettingRow
          title="动作跟练模式"
          desc={
            cameraEnabled
              ? '使用本地前置摄像头实时识别动作并计次或计时'
              : '不开启摄像头，全部 31 个动作自动切换为倒计时跟练'
          }
          wrap
        >
          <SlidingSegment
            value={trackingMode}
            options={TRACKING_INPUT_OPTIONS}
            className="s-seg"
            outerG2="12"
            pillG2="9"
            ariaLabel="动作跟练模式"
            onChange={handleTrackingModeChange}
          />
        </SettingRow>

        <SettingRow
          title="运动展示模式"
          desc={cameraEnabled ? DISPLAY_MODE_DESC[displayMode] : COUNTDOWN_DISPLAY_MODE_DESC[displayMode]}
          wrap
        >
          <SlidingSegment
            value={displayMode}
            options={DISPLAY_MODE_OPTIONS}
            className="s-seg"
            outerG2="12"
            pillG2="9"
            ariaLabel="运动展示模式"
            onChange={(mode) => onUpdateSettings({ workoutDisplayMode: mode })}
          />
        </SettingRow>

        <SettingRow
          title="前置摄像头"
          desc={cameraEnabled ? '仅运动识别与自检时启用，全程本地离线处理' : '纯倒计时模式下不会启用摄像头'}
        >
          <FluentSelect
            value={settings.cameraId}
            disabled={!cameraEnabled}
            options={cameras}
            onChange={(v) => onUpdateSettings({ cameraId: v })}
            minWidth={172}
            maxWidth={218}
          />
        </SettingRow>

        <SettingRow
          title="默认画面模式"
          desc={
            !cameraEnabled
              ? '纯倒计时模式下无需显示摄像头画面'
              : displayMode === 'hud-only'
                ? '单 HUD 模式下仅后台识别，不显示摄像头画面'
                : '全屏与窗口化模式中可随时切换'
          }
        >
          <FluentSelect
            value={settings.defaultPrivacy}
            disabled={!cameraEnabled || displayMode === 'hud-only'}
            options={[
              { value: 'live', label: '真实镜像加辅助线' },
              { value: 'blur', label: '隐私虚化' },
              { value: 'stick', label: '纯火柴人轮廓' }
            ]}
            onChange={(v) => onUpdateSettings({ defaultPrivacy: v })}
            minWidth={172}
          />
        </SettingRow>

        <SettingRow
          title="判定严格度"
          desc={cameraEnabled ? '调节动作幅度识别宽容度' : '纯倒计时模式下按倒计时自动推进'}
        >
          <SlidingSegment
            value={settings.strictness}
            disabled={!cameraEnabled}
            options={STRICTNESS_OPTIONS}
            className="s-seg"
            outerG2="12"
            pillG2="9"
            ariaLabel="判定严格度"
            onChange={(lvl) => onUpdateSettings({ strictness: lvl })}
          />
        </SettingRow>

        <SettingRow title="声音与语音" desc="多层次原声提示音与动作播报" wrap>
          <FluentSelect<SoundProfile>
            value={settings.soundProfile}
            options={[
              { value: 'marimba', label: '温润木琴' },
              { value: 'crystal', label: '清透风铃' },
              { value: 'kalimba', label: '轻柔拇指琴' }
            ]}
            onChange={(v) => {
              onUpdateSettings({ soundProfile: v });
              audioCoach.setProfile(v);
              if (settings.soundEnabled) audioCoach.playPreview(v);
            }}
            minWidth={118}
            compact
          />
          <button
            type="button"
            className="s-btn sm"
            data-g2="10"
            onClick={() => {
              audioCoach.setProfile(settings.soundProfile);
              audioCoach.playPreview(settings.soundProfile);
            }}
          >
            试听
          </button>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12.5 }}>
            音效
            <button
              type="button"
              className={`f-toggle ${settings.soundEnabled ? 'on' : ''}`}
              aria-label="音效开关"
              onClick={() => onUpdateSettings({ soundEnabled: !settings.soundEnabled })}
            />
          </span>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12.5 }}>
            语音
            <button
              type="button"
              className={`f-toggle ${settings.voiceEnabled ? 'on' : ''}`}
              aria-label="语音播报开关"
              onClick={() => onUpdateSettings({ voiceEnabled: !settings.voiceEnabled })}
            />
          </span>
        </SettingRow>

        <SettingRow
          title="无镜头降级跟练"
          desc={
            cameraEnabled
              ? '摄像头不可用时自动转为倒计时跟练'
              : '当前已手动关闭摄像头，默认按倒计时跟练'
          }
        >
          <button
            type="button"
            disabled={!cameraEnabled}
            className={`f-toggle ${settings.noCamFallback ? 'on' : ''}`}
            aria-label="无镜头降级跟练开关"
            onClick={() => onUpdateSettings({ noCamFallback: !settings.noCamFallback })}
          />
        </SettingRow>
      </div>

      <div style={{ background: 'var(--hairline)', height: '100%', minHeight: 310 }} aria-hidden="true" />

      <div style={{ paddingTop: 6 }}>
        <div className="sec-head" style={{ marginBottom: 10 }}>
          <h3>摄像头自检</h3>
          <span>{!cameraEnabled ? '已关闭镜头' : previewOn ? '预览开启' : '待机中'}</span>
        </div>
        <div className="cam-stage" data-g2="16" data-g2-stroke="var(--stroke-strong)">
          <video
            ref={videoRef}
            className="cam-video"
            playsInline
            muted
            style={{ opacity: previewOn ? 1 : 0 }}
          />
          {!previewOn && (
            <div style={{ textAlign: 'center', padding: 16, width: '100%', zIndex: 2 }}>
              <div style={{ maxWidth: 168, margin: '0 auto', display: 'flex', justifyContent: 'center' }}>
                <ExerciseFigureSvg exerciseId="neck_turn" height={96} frameless />
              </div>
              <div style={{ fontSize: 12.5, marginTop: 10, opacity: 0.85 }}>
                {cameraEnabled ? '摄像头待机中' : '纯倒计时模式，不会调用摄像头'}
              </div>
            </div>
          )}
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginTop: 12 }}>
          <button
            type="button"
            className="s-btn"
            data-g2="11"
            disabled={!cameraEnabled}
            onClick={toggleCameraPreview}
          >
            {previewOn ? '关闭预览' : '开启预览'}
          </button>
          <button
            type="button"
            className="s-btn primary"
            data-g2="11"
            onClick={() => {
              stopPreviewCamera();
              onTestFullOverlay();
            }}
          >
            {DISPLAY_MODE_TEST_LABEL[displayMode]}
          </button>
        </div>
      </div>
    </div>
  );
};
