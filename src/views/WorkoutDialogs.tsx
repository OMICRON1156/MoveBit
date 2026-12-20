import React from 'react';
import { ExerciseFigureSvg } from '../components/ExerciseFigureSvg';
import { IconCheck } from '../components/Icons';
import type { ResolvedExercise } from '../data/exerciseCatalog';

interface HudPointerProps {
  onPointerEnter?: () => void;
  onPointerLeave?: () => void;
}

export const WorkoutDoneView: React.FC<{
  isHudOnly: boolean;
  elapsedMin: number;
  completedSets: number;
  outroSec: number;
  hudPointerProps: HudPointerProps;
  onFinish: () => void;
}> = ({ isHudOnly, elapsedMin, completedSets, outroSec, hudPointerProps, onFinish }) => {
  const doneBody = (
    <div
      className={isHudOnly ? 'hud-glass' : 'f-card'}
      data-g2="20"
      data-g2-stroke={isHudOnly ? 'rgba(255, 255, 255, 0.14)' : 'var(--stroke-card)'}
      style={{ maxWidth: 440, textAlign: 'center', padding: '32px 28px' }}
      {...hudPointerProps}
    >
      <div
        style={{
          width: 54,
          height: 54,
          borderRadius: '50%',
          background: 'var(--accent-soft)',
          color: 'var(--accent)',
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          marginBottom: 14
        }}
      >
        <IconCheck size={26} />
      </div>
      <h2 style={{ margin: '0 0 8px', fontSize: 22 }}>本次运动已完成</h2>
      <p style={{ margin: '0 0 18px', fontSize: 13.5, color: 'var(--text-secondary)' }}>
        今日进度已记录<span className="sep" />摄像头已关闭
      </p>
      <div style={{ display: 'flex', justifyContent: 'center', gap: 10, marginBottom: 22 }}>
        <span className="chip chip-accent" data-g2="10">
          约 {elapsedMin} 分钟
        </span>
        <span className="chip chip-ok" data-g2="10">
          已完成 {completedSets} 组
        </span>
      </div>
      <button
        type="button"
        className={isHudOnly ? 'hud-btn hud-btn-primary hud-btn-pill' : 'f-btn f-btn-primary f-btn-pill'}
        data-g2="15"
        onClick={onFinish}
      >
        返回桌面（{outroSec}s 后自动收起）
      </button>
    </div>
  );

  if (isHudOnly) {
    return (
      <div className="hud-stage hud-mode-only">
        <div className="hud-center-stage">{doneBody}</div>
      </div>
    );
  }
  return <div className="acrylic-overlay-shell">{doneBody}</div>;
};

export const WorkoutRestModal: React.FC<{
  restLeft: number;
  nextEx: ResolvedExercise;
  nextIndexLabel: string;
  hudPointerProps: HudPointerProps;
  onExtendRest: () => void;
  onStartNext: () => void;
}> = ({ restLeft, nextEx, nextIndexLabel, hudPointerProps, onExtendRest, onStartNext }) => (
  <div className="hud-center-stage" style={{ zIndex: 22 }}>
    <div
      className="hud-glass"
      data-g2="20"
      data-g2-stroke="rgba(255, 255, 255, 0.14)"
      style={{ maxWidth: 480, width: '100%', textAlign: 'center', padding: '26px 28px' }}
      {...hudPointerProps}
    >
      <span className="chip chip-accent" data-g2="10" style={{ marginBottom: 6 }}>
        组间休息
      </span>
      <div
        style={{
          fontSize: 44,
          fontWeight: 700,
          fontVariantNumeric: 'tabular-nums',
          color: 'var(--accent)',
          margin: '2px 0'
        }}
      >
        {restLeft}s
      </div>
      <div
        data-g2="14"
        style={{
          display: 'grid',
          gridTemplateColumns: '130px minmax(0, 1fr)',
          alignItems: 'center',
          gap: 16,
          margin: '14px 0 20px',
          padding: 12,
          background: 'rgba(255,255,255,0.06)'
        }}
      >
        <ExerciseFigureSvg
          exerciseId={nextEx.id}
          height={112}
          g2Radius="12"
          g2Stroke="rgba(255, 255, 255, 0.10)"
        />
        <div style={{ textAlign: 'left' }}>
          <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>下一个动作（{nextIndexLabel}）</div>
          <div style={{ fontSize: 16.5, fontWeight: 700, margin: '3px 0' }}>{nextEx.name}</div>
          <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
            {nextEx.splitStages
              ? `${nextEx.mode === 'hold' ? '左右各 ' : '两段共 '}${nextEx.mode === 'hold' ? Math.round(nextEx.target / 2) : nextEx.target} ${nextEx.unit}`
              : `${nextEx.target} ${nextEx.unit}`}
            <span className="sep" />
            {nextEx.part}
          </div>
        </div>
      </div>
      <div style={{ display: 'flex', justifyContent: 'center', gap: 10 }}>
        <button
          type="button"
          className="hud-btn hud-btn-pill"
          data-g2="14"
          data-g2-stroke="rgba(255, 255, 255, 0.14)"
          onClick={onExtendRest}
        >
          再歇 10 秒
        </button>
        <button
          type="button"
          className="hud-btn hud-btn-pill hud-btn-primary"
          data-g2="14"
          onClick={onStartNext}
        >
          立刻开始
        </button>
      </div>
    </div>
  </div>
);

export const WorkoutEscModal: React.FC<{
  defaultSnooze: number;
  onResume: () => void;
  onSnooze: () => void;
  onFinishPartial: () => void;
  onSkip: () => void;
}> = ({ defaultSnooze, onResume, onSnooze, onFinishPartial, onSkip }) => (
  <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="暂停或结束确认">
    <div className="modal-card" data-g2="20" data-g2-stroke="var(--stroke-strong)" style={{ maxWidth: 390 }}>
      <div style={{ fontSize: 16, fontWeight: 700, marginBottom: 6 }}>暂停或结束本次运动？</div>
      <p style={{ fontSize: 13, color: 'var(--text-secondary)', margin: '0 0 16px' }}>
        已完成部分会自动计入今日记录，退出后摄像头立即关闭。
      </p>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <button type="button" className="f-btn f-btn-primary" data-g2="11" onClick={onResume}>
          继续运动
        </button>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
          <button
            type="button"
            className="f-btn"
            data-g2="11"
            data-g2-stroke="var(--stroke-control)"
            onClick={onSnooze}
          >
            稍后 {defaultSnooze} 分钟
          </button>
          <button
            type="button"
            className="f-btn"
            data-g2="11"
            data-g2-stroke="var(--stroke-control)"
            onClick={onFinishPartial}
          >
            提前结束
          </button>
        </div>
        <button type="button" className="f-btn f-btn-subtle" data-g2="11" onClick={onSkip}>
          跳过本次提醒
        </button>
      </div>
    </div>
  </div>
);
