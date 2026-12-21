import { describe, expect, it } from 'vitest';
import {
  computeFixedMonthHeatmap,
  computePeriodAnalytics,
  computeStreakDays,
  computeTodaySummary,
  formatSnackEquivalent
} from '../src/engine/analytics';
import type { HistoryRecord } from '../src/types/models';

const sampleRecords: HistoryRecord[] = [
  {
    id: '1',
    timestamp: new Date(2026, 11, 19, 14, 0).getTime(),
    dateKey: '2026-12-19',
    timeLabel: '14:00',
    tier: 'macro',
    status: 'done',
    title: '站立大锻炼',
    detail: '徒手深蹲 / 开合步',
    durationSec: 600,
    completedReps: 40,
    estimatedKcal: 118,
    bodyParts: { 下肢: 240, 有氧: 160, 肩背: 200 }
  },
  {
    id: '2',
    timestamp: new Date(2026, 11, 19, 11, 0).getTime(),
    dateKey: '2026-12-19',
    timeLabel: '11:00',
    tier: 'micro',
    status: 'partial',
    title: '坐姿轻放松',
    detail: '提前结束',
    durationSec: 180,
    completedReps: 12,
    estimatedKcal: 8,
    bodyParts: { 颈部: 180 }
  },
  {
    id: '3',
    timestamp: new Date(2026, 11, 18, 15, 0).getTime(),
    dateKey: '2026-12-18',
    timeLabel: '15:00',
    tier: 'micro',
    status: 'done',
    title: '坐姿轻放松',
    detail: '肩背舒展',
    durationSec: 300,
    completedReps: 18,
    estimatedKcal: 12,
    bodyParts: { 肩背: 300 }
  },
  {
    id: '4',
    timestamp: new Date(2026, 11, 17, 15, 0).getTime(),
    dateKey: '2026-12-17',
    timeLabel: '15:00',
    tier: 'micro',
    status: 'snoozed',
    title: '轻放松提醒',
    detail: '已顺延',
    durationSec: 0,
    completedReps: 0,
    estimatedKcal: 0,
    bodyParts: {}
  }
];

describe('Analytics Engine (5 Split Body Parts + Snack Ladder + Fixed 5x7 Mon Heatmap)', () => {
  const now = new Date(2026, 11, 19, 16, 0, 0);

  it('preserves streak on any valid workout and ignores snoozed-only days', () => {
    expect(computeStreakDays(sampleRecords, now)).toBe(2);
  });

  it('converts kcal into calibrated motivating snack equivalents without fruits/veggies', () => {
    expect(formatSnackEquivalent(0)).toBe('');
    expect(formatSnackEquivalent(24)).toBe('约 1 颗奶糖');
    expect(formatSnackEquivalent(48)).toBe('约 1 块奥利奥');
    expect(formatSnackEquivalent(74)).toBe('约 1 颗费列罗');
    expect(formatSnackEquivalent(118)).toBe('约 1 个蛋黄派');
    expect(formatSnackEquivalent(148)).toBe('约 1 听可乐');
    expect(formatSnackEquivalent(195)).toBe('约 1 小包薯片');
    expect(formatSnackEquivalent(260)).toBe('约 1 个蛋挞');
    expect(formatSnackEquivalent(340)).toBe('约 1 份中薯条');
    expect(formatSnackEquivalent(450)).toBe('约 1 杯珍珠奶茶');
    expect(formatSnackEquivalent(580)).toBe('约 1 个炸鸡汉堡');
    expect(formatSnackEquivalent(920)).toBe('约 2 杯珍珠奶茶');
  });

  it('aggregates done and partial workouts into today summary with 5 body parts', () => {
    const today = computeTodaySummary(sampleRecords, 20, now);
    expect(today.totalMinutes).toBe(13);
    expect(today.totalReps).toBe(52);
    expect(today.totalKcal).toBe(126);
    expect(today.snackEquivalent).toBe('约 1 个蛋黄派');
    expect(today.todayRecords.length).toBe(2);
    expect(today.bodyPartPercentages.length).toBe(6);
    expect(today.bodyPartPercentages.reduce((s, p) => s + p.pct, 0)).toBe(100);
    expect(today.bodyPartPercentages.find((p) => p.part === '下肢')?.pct).toBeGreaterThan(25);
    expect(today.bodyPartPercentages.find((p) => p.part === '有氧')?.pct).toBeGreaterThan(15);
  });

  it('migrates legacy 下肢与有氧 records cleanly into 下肢 and 有氧', () => {
    const legacyRec = {
      ...sampleRecords[0],
      bodyParts: { ['下肢与有氧' as string]: 400 } as unknown as HistoryRecord['bodyParts']
    };
    const today = computeTodaySummary([legacyRec], 20, now);
    expect(today.bodyPartPercentages.find((p) => p.part === '下肢')?.pct).toBe(50);
    expect(today.bodyPartPercentages.find((p) => p.part === '有氧')?.pct).toBe(50);
  });

  it('produces 4 dynamic KPIs, daily month series, 5 split parts, and an invariant 5x7 Monday-first heatmap', () => {
    const week = computePeriodAnalytics(sampleRecords, 'week', 10, now);
    const month = computePeriodAnalytics(sampleRecords, 'month', 10, now);
    const fixed = computeFixedMonthHeatmap(sampleRecords, 10, now);

    expect(week.kpis).toHaveLength(4);
    expect(week.kpis[0].label).toBe('近 7 天累计时长');
    expect(week.kpis[1].value).toBe('1 / 7 天');
    expect(week.kpis[2].label).toBe('累计完成动作');
    expect(week.kpis[3].label).toBe('日均活力时长');
    expect(week.series).toHaveLength(7);

    expect(month.kpis[0].label).toBe('本月累计时长');
    expect(month.kpis[1].value).toBe('1 / 31 天');
    expect(month.kpis[2].label).toBe('本月完成动作');
    expect(month.kpis[3].label).toBe('本月日均时长');
    expect(month.series).toHaveLength(31);

    // Fixed 5x7 (35 cells) Monday-first calendar matrix never shifts between week and month
    expect(fixed).toHaveLength(35);
    expect(week.heatmapCells).toEqual(month.heatmapCells);
    // Dec 1, 2026 is Tuesday -> index 0 is out-of-month Monday, index 1 is Dec 1
    expect(fixed[0].inMonth).toBe(false);
    expect(fixed[1].inMonth).toBe(true);
    expect(fixed[1].dayNum).toBe(1);

    expect(week.partBreakdown).toHaveLength(6);
    expect(week.partBreakdown.map((p) => p.part).sort()).toEqual(['上肢', '下肢', '手部', '有氧', '肩背', '颈部'].sort());
  });
});
