import React, { useEffect, useMemo, useRef, useState } from 'react';
import { SlidingSegment } from '../components/SlidingSegment';
import { computePeriodAnalytics, type HeatmapCell, type PeriodSeriesPoint } from '../engine/analytics';
import type { HistoryRecord, SettingsConfig } from '../types/models';

interface RecordsViewProps {
  history: HistoryRecord[];
  settings: SettingsConfig;
}

const RANGE_OPTIONS: Array<{ value: 'week' | 'month'; label: string }> = [
  { value: 'week', label: '近 7 天' },
  { value: 'month', label: '本月' }
];

export const RecordsView: React.FC<RecordsViewProps> = ({ history, settings }) => {
  const [range, setRange] = useState<'week' | 'month'>('week');
  const [barTip, setBarTip] = useState<{ visible: boolean; point: PeriodSeriesPoint | null; leftPx: number }>({
    visible: false,
    point: null,
    leftPx: 140
  });
  const [heatTip, setHeatTip] = useState<{ visible: boolean; cell: HeatmapCell | null; leftPx: number; topPx: number }>({
    visible: false,
    cell: null,
    leftPx: 80,
    topPx: 24
  });
  const stageRef = useRef<HTMLDivElement>(null);
  const barTipRef = useRef<HTMLDivElement>(null);
  const heatWrapRef = useRef<HTMLDivElement>(null);
  const heatTipRef = useRef<HTMLDivElement>(null);
  const [stageH, setStageH] = useState<number>(364);

  const handleBarEnter = (point: PeriodSeriesPoint, e: React.MouseEvent<HTMLDivElement>) => {
    const stageEl = stageRef.current;
    if (!stageEl) return;
    const sr = stageEl.getBoundingClientRect();
    const br = e.currentTarget.getBoundingClientRect();
    const halfW = Math.max(108, Math.ceil((barTipRef.current?.offsetWidth || 216) / 2) + 4);
    const maxCenter = Math.max(halfW, sr.width - halfW);
    const clamped = Math.max(halfW, Math.min(maxCenter, br.left - sr.left + br.width / 2));
    setBarTip({ visible: true, point, leftPx: clamped });
  };

  const handleHeatEnter = (cell: HeatmapCell, e: React.MouseEvent<HTMLDivElement>) => {
    if (!cell.inMonth) {
      setHeatTip((prev) => (prev.visible ? { ...prev, visible: false } : prev));
      return;
    }
    const wrapEl = heatWrapRef.current;
    if (!wrapEl) return;
    const wr = wrapEl.getBoundingClientRect();
    const cr = e.currentTarget.getBoundingClientRect();
    const halfW = Math.max(66, Math.ceil((heatTipRef.current?.offsetWidth || 124) / 2) + 4);
    const maxCenter = Math.max(halfW, wr.width - halfW);
    const leftPx = Math.max(halfW, Math.min(maxCenter, cr.left - wr.left + cr.width / 2));
    const topPx = cr.top - wr.top;
    setHeatTip({ visible: true, cell, leftPx, topPx });
  };

  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const sync = () => {
      const h = el.clientHeight;
      if (h > 120) setStageH(h);
    };
    sync();
    const ro = new ResizeObserver(sync);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const data = useMemo(
    () => computePeriodAnalytics(history, range, settings.dailyGoalMin),
    [history, range, settings.dailyGoalMin]
  );

  const goal = data.dailyGoalMin;
  const avgMins = data.averageMinutes;
  const maxDataVal = Math.max(goal, ...data.series.map((b) => b.minutes));

  // Tallest bar strictly occupies 75% of the trend chart panel height
  const maxBarH = Math.max(120, Math.round(stageH * 0.75));
  const xAxisPad = 26;

  const goalBottomPx = Math.round((goal / maxDataVal) * maxBarH) + xAxisPad;
  const avgBottomPx = Math.round((avgMins / maxDataVal) * maxBarH) + xAxisPad;
  const closeGap = Math.abs(goalBottomPx - avgBottomPx) < 26;
  const goalTagBottom = closeGap
    ? goalBottomPx >= avgBottomPx
      ? goalBottomPx + 6
      : Math.max(16, goalBottomPx - 6)
    : goalBottomPx;
  const avgTagBottom = closeGap
    ? avgBottomPx < goalBottomPx
      ? Math.max(16, avgBottomPx - 6)
      : avgBottomPx + 6
    : Math.max(16, avgBottomPx);

  const barG2 = range === 'month' ? '5,5,2,2' : '10,10,4,4';
  const maxPartPct = Math.max(0, ...data.partBreakdown.map((p) => p.pct));

  return (
    <section className="page-stage" aria-label="运动记录">
      {/* UPPER AIRY TRANSLUCENT ACRYLIC DECK */}
      <div className="stage-upper rec-upper anim-upper">
        <div className="rec-head-row">
          <h2>运动记录</h2>
          <SlidingSegment
            value={range}
            options={RANGE_OPTIONS}
            className="rec-range-seg"
            outerG2="14"
            pillG2="10"
            ariaLabel="统计时间范围"
            onChange={(next) => {
              setBarTip((prev) => ({ ...prev, visible: false }));
              setRange(next);
            }}
          />
        </div>

        <div className="rec-kpi-row">
          {data.kpis.map((kpi, idx) => (
            <div
              key={idx}
              className={`rec-kpi ${idx === 0 ? 'primary' : ''}`}
              data-g2={idx === 0 ? '18' : undefined}
            >
              <span key={`${range}-lbl-${idx}`} className="anim-kpi-swap" style={{ animationDelay: `${idx * 25}ms` }}>
                {kpi.label}
              </span>
              <strong
                key={`${range}-val-${idx}`}
                className="num-tab anim-kpi-swap"
                style={{ animationDelay: `${idx * 25 + 20}ms` }}
              >
                {kpi.value}
              </strong>
            </div>
          ))}
        </div>
      </div>

      {/* LOWER DENSE RISING G2 ACTION SHEET */}
      <div className="stage-lower-wrap anim-sheet">
        <div className="stage-lower rec-lower" data-g2="32,32,0,0" data-g2-top-edge="var(--sheet-top-edge)">
          {/* LEFT: 75% TALL BAR CHART + LEFT-RAIL G2 DUAL REFERENCE BADGES */}
          <div className="rec-col">
            <div className="sec-head" style={{ marginBottom: 6 }}>
              <h3 key={`title-${range}`} className="anim-kpi-swap">
                {data.chartTitle}
              </h3>
            </div>

            <div className="rec-chart-stage" ref={stageRef}>
              <div
                ref={barTipRef}
                className={`rec-chart-tip ${barTip.visible ? 'show' : ''}`}
                data-g2="12"
                style={{ left: `${barTip.leftPx}px` }}
              >
                {barTip.point
                  ? `${barTip.point.fullLabel} ${barTip.point.minutes} 分钟（完成 ${barTip.point.reps} 次动作）`
                  : ''}
              </div>

              <div className={`rec-chart-area ${range === 'month' ? 'month-mode' : ''} ${barTip.visible ? 'has-hover' : ''}`}>
                {/* Goal Dashed Line + Left G2 Rounded-Rectangle Badge */}
                <div className="rec-ref-line goal" style={{ bottom: `${goalBottomPx}px` }} />
                <span
                  className="rec-ref-tag goal num-tab"
                  data-g2="8"
                  data-g2-stroke="color-mix(in srgb, var(--accent) 42%, transparent)"
                  style={{ bottom: `${goalTagBottom}px` }}
                >
                  目标 {goal} 分钟
                </span>

                {/* Average Dashed Line + Left G2 Rounded-Rectangle Badge */}
                <div className="rec-ref-line avg" style={{ bottom: `${avgBottomPx}px` }} />
                <span
                  className="rec-ref-tag avg num-tab"
                  data-g2="8"
                  data-g2-stroke="color-mix(in srgb, var(--accent-2) 45%, transparent)"
                  style={{ bottom: `${avgTagBottom}px` }}
                >
                  平均 {avgMins} 分钟
                </span>

                {data.series.map((b, idx) => {
                  const h = b.minutes > 0 ? Math.max(8, Math.round((b.minutes / maxDataVal) * maxBarH)) : 6;
                  const delayMs = range === 'month' ? Math.min(idx * 8, 220) : idx * 28;
                  const isHovered = barTip.visible && barTip.point?.dateKey === b.dateKey;
                  return (
                    <div
                      key={`${range}-${b.dateKey}`}
                      className={`rec-bar-col ${isHovered ? 'hovered' : ''}`}
                      onMouseEnter={(e) => handleBarEnter(b, e)}
                      onMouseLeave={() => setBarTip((prev) => ({ ...prev, visible: false }))}
                    >
                      <div
                        className={`rec-bar ${b.metGoal ? 'met' : ''} ${b.minutes <= 0 ? 'empty' : ''}`}
                        style={{
                          height: `${h}px`,
                          animationDelay: `${delayMs}ms`
                        }}
                        data-g2={barG2}
                      />
                      <span className="rec-bar-lbl num-tab">{b.label}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* RIGHT: FIXED 5x7 MONDAY-FIRST HEATMAP + 5-PART RELATIVE BALANCE */}
          <div className="rec-col">
            <div className="rec-right-stack">
              <div className="rec-heat-wrap" ref={heatWrapRef}>
                <div
                  ref={heatTipRef}
                  className={`rec-heat-tip num-tab ${heatTip.visible ? 'show' : ''}`}
                  data-g2="10"
                  style={{ left: `${heatTip.leftPx}px`, top: `${heatTip.topPx}px` }}
                >
                  {heatTip.cell
                    ? `${heatTip.cell.dateKey.slice(5)} ${heatTip.cell.minutes > 0 ? `${heatTip.cell.minutes} 分钟` : '无记录'}`
                    : ''}
                </div>
                <div className="sec-head" style={{ marginBottom: 2 }}>
                  <h3>打卡热力</h3>
                </div>
                <div className="rec-weekdays" aria-hidden="true">
                  <span>一</span>
                  <span>二</span>
                  <span>三</span>
                  <span>四</span>
                  <span>五</span>
                  <span>六</span>
                  <span>日</span>
                </div>
                <div className="rec-heat-grid" onMouseLeave={() => setHeatTip((prev) => ({ ...prev, visible: false }))}>
                  {data.heatmapCells.map((cell, idx) => {
                    const row = Math.floor(idx / 7);
                    const col = idx % 7;
                    const waveDelay = Math.min(200, (row + col) * 20);
                    return (
                      <div
                        key={cell.dateKey}
                        className={!cell.inMonth ? 'rec-hcell out' : `rec-hcell ${cell.level > 0 ? `l${cell.level}` : ''}`}
                        style={{ animationDelay: `${waveDelay}ms` }}
                        data-g2="6"
                        onMouseEnter={(e) => handleHeatEnter(cell, e)}
                      />
                    );
                  })}
                </div>
                <div className="rec-heat-legend">
                  <span className="num-tab">连续打卡 {data.streakDays} 天</span>
                  <span className="rec-legend-dots">
                    <span>少</span>
                    <i style={{ background: 'var(--heat-0)' }} data-g2="3" />
                    <i style={{ background: 'var(--heat-1)' }} data-g2="3" />
                    <i style={{ background: 'var(--heat-2)' }} data-g2="3" />
                    <i style={{ background: 'var(--heat-4)' }} data-g2="3" />
                    <span>多</span>
                  </span>
                </div>
              </div>

              <div className="rec-parts-wrap">
                <div className="sec-head" style={{ marginBottom: 2 }}>
                  <h3>部位均衡</h3>
                  <span key={`psub-${range}`} className="anim-kpi-swap">
                    {data.partSubtitle}
                  </span>
                </div>
                <div className="rec-part-list">
                  {data.partBreakdown.map((p, idx) => {
                    const relWidth = maxPartPct > 0 && p.pct > 0 ? (p.pct / maxPartPct) * 100 : 0;
                    const isMax = maxPartPct > 0 && relWidth >= 99.9;
                    return (
                      <div key={p.part} className="rec-part-row">
                        <div className="rec-part-meta">
                          <strong>
                            <i style={{ background: p.tone }} />
                            {p.part}
                          </strong>
                          <span className="num-tab">
                            {p.pct}%（{p.minutes} 分钟）
                          </span>
                        </div>
                        <div className="rec-part-bar">
                          {relWidth > 0 && (
                            <div
                              key={`${range}-${p.part}`}
                              className="rec-part-fill"
                              style={{
                                width: `${relWidth.toFixed(1)}%`,
                                background: p.tone,
                                animationDelay: `${idx * 35}ms`
                              }}
                            />
                          )}
                          {!isMax && <div className="rec-part-rem" />}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
