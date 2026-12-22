import React, { useEffect, useRef, useState } from 'react';
import {
  IconBicepsFlexed,
  IconClock,
  IconFeather,
  IconFlame,
  IconFootprints,
  IconHand,
  IconOrbit,
  IconPlaySolid,
  IconUnfoldHorizontal
} from '../components/Icons';
import { computeTodaySummary, isValidWorkoutRecord, type BodyPartStat } from '../engine/analytics';
import type { ExerciseTier, HistoryRecord, SchedulerSnapshot, SettingsConfig } from '../types/models';

interface DashboardViewProps {
  history: HistoryRecord[];
  settings: SettingsConfig;
  scheduler: SchedulerSnapshot;
  onStartWorkout: (tier: ExerciseTier, customExerciseIds?: string[]) => void;
}

function fmtCountdown(sec: number, phase: SchedulerSnapshot['phase'], startupSec: number, enabled: boolean): string {
  if (!enabled || phase === 'all-disabled') return '已关闭';
  switch (phase) {
    case 'startup-delay':
      return `等待 ${Math.max(1, Math.ceil(startupSec / 60))} 分钟`;
    case 'idle-paused':
      return '离开暂停中';
    case 'lunch-dnd':
      return '午休免打扰';
    case 'after-hours':
      return '休息时间';
    case 'paused-manual':
      return '已暂停提醒';
    case 'dnd-manual':
      return '免打扰中';
    case 'meeting-defer':
      return '会议避让中';
    case 'in-session':
      return '运动进行中';
    default:
      return `${Math.max(1, Math.ceil(sec / 60))} 分钟后`;
  }
}

interface QuickPartConfig {
  title: string;
  countText: string;
  toneVar: string;
  tier: ExerciseTier;
  ids: string[];
  icon: React.ReactNode;
}

const QUICK_PARTS: QuickPartConfig[] = [
  {
    title: '颈部舒缓',
    countText: '3 动作',
    toneVar: 'var(--tone-3)',
    tier: 'micro',
    ids: ['neck_turn', 'neck_tilt', 'neck_up'],
    icon: <IconOrbit size={18} />
  },
  {
    title: '肩背展开',
    countText: '6 动作',
    toneVar: 'var(--tone-1)',
    tier: 'micro',
    ids: ['shoulder_shrug', 'shoulder_roll', 'chest_open', 'upper_back_stretch', 'anterior_shoulder_stretch', 'shoulder_touch_twist'],
    icon: <IconUnfoldHorizontal size={18} />
  },
  {
    title: '上肢伸展',
    countText: '5 动作',
    toneVar: 'var(--tone-4)',
    tier: 'micro',
    ids: ['overhead_stretch', 'seated_side', 'arm_cross_stretch', 'triceps_stretch', 'forearm_stretch'],
    icon: <IconBicepsFlexed size={18} />
  },
  {
    title: '手腕活络',
    countText: '7 动作',
    toneVar: 'var(--tone-6)',
    tier: 'micro',
    ids: [
      'wrist_side_bend',
      'wrist_up_down',
      'palm_arch_find',
      'palm_arch_cup',
      'gesture_six_spiral',
      'gesture_eight_resist',
      'gesture_eight_circle'
    ],
    icon: <IconHand size={18} />
  },
  {
    title: '下肢循环',
    countText: '3 动作',
    toneVar: 'var(--tone-2)',
    tier: 'macro',
    ids: ['squat', 'standing_lunge', 'calf_raise'],
    icon: <IconFootprints size={18} />
  },
  {
    title: '有氧活力',
    countText: '3 动作',
    toneVar: 'var(--tone-5)',
    tier: 'macro',
    ids: ['jumping_jack', 'high_knees', 'cross_knee'],
    icon: <IconFlame size={18} />
  }
];

function useCountUp(target: number, durationMs = 340): number {
  const [val, setVal] = useState(0);
  const fromRef = useRef(0);

  useEffect(() => {
    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced || target <= 0) {
      fromRef.current = target;
      setVal(target);
      return;
    }
    const startVal = fromRef.current;
    const startMs = performance.now();
    let rafId = 0;
    const step = (now: number) => {
      const t = Math.min(1, (now - startMs) / durationMs);
      const eased = 1 - Math.pow(1 - t, 3);
      const cur = Math.round(startVal + (target - startVal) * eased);
      setVal(cur);
      if (t < 1) {
        rafId = window.requestAnimationFrame(step);
      } else {
        fromRef.current = target;
      }
    };
    rafId = window.requestAnimationFrame(step);
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [target, durationMs]);

  return val;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  history,
  settings,
  scheduler,
  onStartWorkout
}) => {
  const summary = computeTodaySummary(history, settings.dailyGoalMin);
  const displayMinutes = useCountUp(summary.totalMinutes);
  const todayWorkouts = summary.todayRecords.filter(isValidWorkoutRecord);
  const activeParts = summary.bodyPartPercentages.filter((p) => p.pct > 0);
  const goalPct = summary.goalPercent;

  const barRowRef = useRef<HTMLDivElement>(null);
  const tipRef = useRef<HTMLDivElement>(null);
  const [hoverTip, setHoverTip] = useState<{ part: BodyPartStat; leftPx: number } | null>(null);

  const microText = fmtCountdown(
    scheduler.microRemainingSec,
    scheduler.phase,
    scheduler.startupDelayRemainingSec,
    settings.microEnabled
  );
  const macroText = fmtCountdown(
    scheduler.macroRemainingSec,
    scheduler.phase,
    scheduler.startupDelayRemainingSec,
    settings.macroEnabled
  );

  const handleSegEnter = (part: BodyPartStat, e: React.MouseEvent<HTMLDivElement>) => {
    const rowEl = barRowRef.current;
    if (!rowEl) return;
    const rr = rowEl.getBoundingClientRect();
    const sr = e.currentTarget.getBoundingClientRect();
    const halfW = Math.max(84, Math.ceil((tipRef.current?.offsetWidth || 168) / 2) + 4);
    const maxCenter = Math.max(halfW, rr.width - halfW);
    const clamped = Math.max(halfW, Math.min(maxCenter, sr.left - rr.left + sr.width / 2));
    setHoverTip({ part, leftPx: clamped });
  };

  return (
    <section className="page-stage" aria-label="今日看板">
      {/* UPPER AIRY TRANSLUCENT ACRYLIC DECK */}
      <div className="stage-upper dash-upper anim-upper">
        <div>
          <div className="dash-eyebrow">今日活动总览</div>
          <div className="dash-hero-num">
            <strong className="num-tab">{displayMinutes}</strong>
            <span>分钟 / 每日目标 {settings.dailyGoalMin} 分钟</span>
          </div>

          {/* PURE FLAT MATTE BORDERLESS 5-PART CAPSULE BAR + STANDALONE GRAY UNREACHED CAPSULE */}
          <div className="dash-bar-wrap">
            <div
              ref={tipRef}
              className={`dash-tip ${hoverTip ? 'show' : ''}`}
              data-g2="12"
              style={{ left: hoverTip ? `${hoverTip.leftPx}px` : '50%' }}
            >
              <span
                style={{
                  width: 8,
                  height: 8,
                  borderRadius: '50%',
                  display: 'inline-block',
                  background: hoverTip?.part.tone || 'var(--accent)'
                }}
              />
              <span>
                {hoverTip ? `${hoverTip.part.part} ${hoverTip.part.pct}%（${hoverTip.part.minutes} 分钟）` : ''}
              </span>
            </div>

            <div ref={barRowRef} className={`dash-bar-row ${hoverTip ? 'has-hover' : ''}`}>
              {activeParts.length > 0 && goalPct > 0 ? (
                <>
                  {activeParts.map((p, idx) => {
                    const widthPct = Math.max(2.5, (p.pct / 100) * Math.min(100, goalPct));
                    const isHovered = hoverTip?.part.part === p.part;
                    return (
                      <div
                        key={p.part}
                        className={`dash-cap ${isHovered ? 'hovered' : ''}`}
                        style={{
                          width: `${widthPct.toFixed(2)}%`,
                          background: p.tone,
                          animationDelay: `${idx * 35}ms`
                        }}
                        onMouseEnter={(e) => handleSegEnter(p, e)}
                        onMouseLeave={() => setHoverTip(null)}
                      />
                    );
                  })}
                  {goalPct < 100 && <div className="dash-cap rem" />}
                </>
              ) : (
                <div className="dash-cap rem" />
              )}
            </div>
          </div>
        </div>

        {/* UPPER-RIGHT: 2-OVER-3 EQUAL-WIDTH METRICS */}
        <div className="dash-metrics">
          <div className="dash-m-top">
            <div className="dash-cd" data-g2="18" style={settings.microEnabled ? undefined : { opacity: 0.62 }}>
              <span>下一次轻放松</span>
              <strong className="num-tab" style={{ color: settings.microEnabled ? 'var(--accent)' : 'var(--text-tertiary)' }}>
                {microText}
              </strong>
            </div>
            <div className="dash-cd cd2" data-g2="18" style={settings.macroEnabled ? undefined : { opacity: 0.62 }}>
              <span>下一次大锻炼</span>
              <strong className="num-tab" style={{ color: settings.macroEnabled ? 'var(--accent-2)' : 'var(--text-tertiary)' }}>
                {macroText}
              </strong>
            </div>
          </div>

          <div className="dash-m-bot">
            <div className="dash-stat">
              <span>连续打卡</span>
              <strong className="num-tab">{summary.streakDays} 天</strong>
            </div>
            <div className="dash-stat">
              <span>累计完成动作</span>
              <strong className="num-tab">{summary.totalReps} 次</strong>
            </div>
            <div className="dash-stat">
              <span>估算消耗热量</span>
              <div className="dash-kcal-row">
                <strong className="num-tab">{summary.totalKcal} kcal</strong>
                {summary.snackEquivalent && <span className="dash-snack">{summary.snackEquivalent}</span>}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* LOWER DENSE RISING G2 ACTION SHEET */}
      <div className="stage-lower-wrap anim-sheet">
        <div className="stage-lower dash-lower" data-g2="32,32,0,0" data-g2-top-edge="var(--sheet-top-edge)">
          {/* LEFT: 5-ROW DEFAULT RHYTHM SCROLLABLE TODAY LOG / EMPTY PLACEHOLDER */}
          <div className="dash-col">
            <div className="sec-head">
              <h3>今日轨迹</h3>
              <span className="num-tab">{todayWorkouts.length} 条记录</span>
            </div>

            <div className="dash-feed-wrap">
              {todayWorkouts.length === 0 ? (
                <div
                  className="dash-empty"
                  data-g2="20"
                  data-g2-stroke="var(--hairline)"
                  data-g2-dash="6 5"
                >
                  <span className="dash-empty-ico" data-g2="16">
                    <IconClock size={24} />
                  </span>
                  <strong>今日暂无运动记录</strong>
                  <span>点击右侧「随时练」即可开始今日第一组活动</span>
                </div>
              ) : (
                <div className="dash-feed">
                  {todayWorkouts.map((rec, idx) => {
                    const isMacro = rec.tier === 'macro';
                    const mins = Math.max(1, Math.round(rec.durationSec / 60));
                    const displayTitle = isMacro ? '站立大锻炼' : '坐姿轻放松';
                    return (
                      <div
                        key={rec.id}
                        className="dash-row"
                        data-g2="16"
                        style={{ animationDelay: `${Math.min(idx, 6) * 35}ms` }}
                      >
                        <div className="dash-row-l">
                          <span className={`dash-ico-badge ${isMacro ? 'macro' : ''}`} data-g2="12">
                            {isMacro ? <IconFlame size={19} /> : <IconFeather size={19} />}
                          </span>
                          <div style={{ minWidth: 0 }}>
                            <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
                              <strong style={{ fontSize: 13.5, fontWeight: 700 }}>{displayTitle}</strong>
                              <span className="num-tab" style={{ fontSize: 11.5, color: 'var(--text-tertiary)' }}>
                                {rec.timeLabel}
                              </span>
                            </div>
                            <div
                              style={{
                                fontSize: 12,
                                color: 'var(--text-secondary)',
                                whiteSpace: 'nowrap',
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                                marginTop: 1
                              }}
                            >
                              {rec.detail || (isMacro ? '全身站立舒展激活' : '坐姿肩颈温和放松')}
                            </div>
                          </div>
                        </div>
                        <span className="dash-row-dur num-tab">{mins} 分钟</span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* RIGHT: QUICK PRACTICE (PROMINENT CTAS + 4 LUCIDE BODY-PART BUTTONS) */}
          <div className="dash-col">
            <div className="sec-head">
              <h3>随时练</h3>
            </div>

            <div className="dash-qp">
              <div className="dash-qp-pair">
                <button
                  type="button"
                  className="dash-hero-btn"
                  data-g2="22"
                  onClick={() => onStartWorkout('micro')}
                >
                  <svg className="dash-sil" viewBox="0 0 96 100" fill="none" aria-hidden="true">
                    <path
                      d="M18 32 C28 16, 56 12, 74 22"
                      stroke="currentColor"
                      strokeWidth="2.5"
                      strokeDasharray="4 5"
                      strokeLinecap="round"
                    />
                    <circle cx="56" cy="28" r="8.5" fill="currentColor" />
                    <path
                      d="M55 41 C49 48 47 59 50 71 L30 73 L25 90"
                      stroke="currentColor"
                      strokeWidth="9"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                    <path
                      d="M55 42 C63 36 72 28 79 18"
                      stroke="currentColor"
                      strokeWidth="7.5"
                      strokeLinecap="round"
                    />
                    <path
                      d="M53 45 C42 46 33 43 26 36"
                      stroke="currentColor"
                      strokeWidth="6.5"
                      strokeLinecap="round"
                    />
                    <path d="M40 82 H74" stroke="currentColor" strokeWidth="4.5" strokeLinecap="round" />
                  </svg>

                  <span className="dash-dur-tag num-tab" data-g2="10">
                    {settings.microDuration} 分钟
                  </span>
                  <div style={{ position: 'relative', zIndex: 1, maxWidth: '86%' }}>
                    <div style={{ fontSize: 16, fontWeight: 800 }}>坐姿轻放松</div>
                    <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', marginTop: 3 }}>
                      肩颈、上肢与手腕舒展
                    </div>
                    <span className="dash-cta" data-g2="11">
                      <IconPlaySolid size={11} />
                      立即开始
                    </span>
                  </div>
                </button>

                <button
                  type="button"
                  className="dash-hero-btn b2"
                  data-g2="22"
                  onClick={() => onStartWorkout('macro')}
                >
                  <svg className="dash-sil" viewBox="0 0 96 100" fill="none" aria-hidden="true">
                    <path
                      d="M14 26 L34 26 M8 38 L26 38"
                      stroke="currentColor"
                      strokeWidth="3"
                      strokeLinecap="round"
                      opacity="0.65"
                    />
                    <circle cx="58" cy="18" r="9" fill="currentColor" />
                    <path
                      d="M32 39 L52 33 L74 44"
                      stroke="currentColor"
                      strokeWidth="8.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                    <path
                      d="M53 34 L46 58 L28 84 M46 58 L68 65 L75 88"
                      stroke="currentColor"
                      strokeWidth="9.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>

                  <span className="dash-dur-tag num-tab" data-g2="10">
                    {settings.macroDuration} 分钟
                  </span>
                  <div style={{ position: 'relative', zIndex: 1, maxWidth: '86%' }}>
                    <div style={{ fontSize: 16, fontWeight: 800 }}>站立大锻炼</div>
                    <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', marginTop: 3 }}>
                      深蹲、开合步与背部激活
                    </div>
                    <span className="dash-cta" data-g2="11">
                      <IconPlaySolid size={11} />
                      立即开始
                    </span>
                  </div>
                </button>
              </div>

              <div className="dash-parts">
                {QUICK_PARTS.map((grp) => (
                  <button
                    key={grp.title}
                    type="button"
                    className="dash-part"
                    style={{ '--c': grp.toneVar } as React.CSSProperties}
                    data-g2="15"
                    onClick={() => onStartWorkout(grp.tier, grp.ids)}
                  >
                    <span className="dash-part-ico" data-g2="10">
                      {grp.icon}
                    </span>
                    <span className="dash-part-text">
                      <strong>{grp.title}</strong>
                      <small>{grp.countText}</small>
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
