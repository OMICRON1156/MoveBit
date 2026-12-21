import type { BodyPart, HistoryRecord } from '../types/models';

export const BODY_PARTS_ORDER: BodyPart[] = ['肩背', '下肢', '颈部', '上肢', '手部', '有氧'];

export const BODY_PART_TONE_VAR: Record<BodyPart, string> = {
  肩背: 'var(--tone-1)',
  下肢: 'var(--tone-2)',
  颈部: 'var(--tone-3)',
  上肢: 'var(--tone-4)',
  有氧: 'var(--tone-5)',
  手部: 'var(--tone-6)'
};

export function formatLocalDateKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function estimateKcal(met: number, weightKg: number, durationSec: number): number {
  const hours = Math.max(0, durationSec) / 3600;
  return Math.round(met * weightKg * hours);
}

/**
 * Converts burned kcal into motivating everyday snack equivalents
 * calibrated against standard commercial snack servings (no fruits/veggies).
 */
export function formatSnackEquivalent(kcal: number): string {
  if (!Number.isFinite(kcal) || kcal <= 0) return '';
  if (kcal < 35) return '约 1 颗奶糖';
  if (kcal < 60) return '约 1 块奥利奥';
  if (kcal < 90) return '约 1 颗费列罗';
  if (kcal < 130) return '约 1 个蛋黄派';
  if (kcal < 165) return '约 1 听可乐';
  if (kcal < 225) return '约 1 小包薯片';
  if (kcal < 300) return '约 1 个蛋挞';
  if (kcal < 400) return '约 1 份中薯条';
  if (kcal < 550) return '约 1 杯珍珠奶茶';
  if (kcal < 700) return '约 1 个炸鸡汉堡';
  return `约 ${Math.max(2, Math.round(kcal / 450))} 杯珍珠奶茶`;
}

export function isValidWorkoutRecord(rec: HistoryRecord): boolean {
  return (rec.status === 'done' || rec.status === 'partial') && rec.durationSec > 0;
}

export function computeStreakDays(records: HistoryRecord[], now: Date = new Date()): number {
  const activeDates = new Set<string>();
  for (const r of records) {
    if (isValidWorkoutRecord(r)) activeDates.add(r.dateKey);
  }
  if (activeDates.size === 0) return 0;

  let streak = 0;
  const cursor = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const todayKey = formatLocalDateKey(cursor);
  // If user hasn't exercised yet today, check whether yesterday kept the streak alive
  if (!activeDates.has(todayKey)) {
    cursor.setDate(cursor.getDate() - 1);
  }

  while (activeDates.has(formatLocalDateKey(cursor))) {
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

export interface BodyPartStat {
  part: BodyPart;
  pct: number;
  minutes: number;
  tone: string;
}

export function addRecordBodyParts(
  target: Record<BodyPart, number>,
  bodyParts: HistoryRecord['bodyParts'] | undefined
): void {
  for (const [rawPart, val] of Object.entries(bodyParts || {})) {
    if (typeof val !== 'number' || val <= 0) continue;
    if (rawPart === '下肢与有氧') {
      // Seamless backward-compatible split for legacy history.json records
      target.下肢 += val * 0.5;
      target.有氧 += val * 0.5;
    } else if (rawPart in target) {
      target[rawPart as BodyPart] += val;
    }
  }
}

function accumulateBodyParts(
  records: HistoryRecord[],
  predicate: (r: HistoryRecord) => boolean
): BodyPartStat[] {
  const partSec: Record<BodyPart, number> = { 肩背: 0, 下肢: 0, 颈部: 0, 上肢: 0, 手部: 0, 有氧: 0 };
  for (const r of records) {
    if (!isValidWorkoutRecord(r) || !predicate(r)) continue;
    addRecordBodyParts(partSec, r.bodyParts);
  }

  const sum = Object.values(partSec).reduce((a, b) => a + b, 0);
  if (sum <= 0) {
    return BODY_PARTS_ORDER.map((part) => ({
      part,
      minutes: 0,
      pct: 0,
      tone: BODY_PART_TONE_VAR[part]
    }));
  }

  // Largest-remainder percentage rounding so positive parts sum cleanly to 100%
  const rawEntries = BODY_PARTS_ORDER.map((part, idx) => {
    const exact = (partSec[part] / sum) * 100;
    return {
      part,
      idx,
      minutes: Math.max(partSec[part] > 0 ? 1 : 0, Math.round(partSec[part] / 60)),
      floor: Math.floor(exact),
      rem: exact - Math.floor(exact),
      sec: partSec[part]
    };
  });

  let remaining = 100 - rawEntries.reduce((s, e) => s + e.floor, 0);
  const byRem = [...rawEntries].sort((a, b) => b.rem - a.rem || b.sec - a.sec);
  for (let i = 0; i < byRem.length && remaining > 0; i++) {
    if (byRem[i].sec > 0) {
      byRem[i].floor += 1;
      remaining -= 1;
    }
  }

  return rawEntries
    .map((e) => ({
      part: e.part,
      pct: e.floor,
      minutes: e.minutes,
      tone: BODY_PART_TONE_VAR[e.part]
    }))
    .sort((a, b) => b.pct - a.pct || BODY_PARTS_ORDER.indexOf(a.part) - BODY_PARTS_ORDER.indexOf(b.part));
}

export interface TodaySummary {
  totalMinutes: number;
  totalSeconds: number;
  totalReps: number;
  totalKcal: number;
  snackEquivalent: string;
  streakDays: number;
  goalPercent: number;
  todayRecords: HistoryRecord[];
  bodyPartPercentages: BodyPartStat[];
}

export function computeTodaySummary(
  records: HistoryRecord[],
  dailyGoalMin: number,
  now: Date = new Date()
): TodaySummary {
  const todayKey = formatLocalDateKey(now);
  const todayRecords = records.filter((r) => r.dateKey === todayKey);

  let totalSeconds = 0;
  let totalReps = 0;
  let totalKcal = 0;

  for (const r of todayRecords) {
    if (!isValidWorkoutRecord(r)) continue;
    totalSeconds += r.durationSec;
    totalReps += r.completedReps;
    totalKcal += r.estimatedKcal;
  }

  const totalMinutes = Math.round(totalSeconds / 60);
  const bodyPartPercentages = accumulateBodyParts(todayRecords, () => true);

  return {
    totalMinutes,
    totalSeconds,
    totalReps,
    totalKcal,
    snackEquivalent: formatSnackEquivalent(totalKcal),
    streakDays: computeStreakDays(records, now),
    goalPercent: Math.min(100, Math.round((totalMinutes / Math.max(1, dailyGoalMin)) * 100)),
    todayRecords,
    bodyPartPercentages
  };
}

export interface HeatmapCell {
  dateKey: string;
  dayNum: number;
  minutes: number;
  level: 0 | 1 | 2 | 3 | 4;
  inMonth: boolean;
  isToday: boolean;
}

function heatLevel(minutes: number, dailyGoalMin: number): 0 | 1 | 2 | 3 | 4 {
  if (minutes <= 0) return 0;
  const g = Math.max(5, dailyGoalMin);
  if (minutes < g * 0.35) return 1;
  if (minutes < g * 0.7) return 2;
  if (minutes < g) return 3;
  return 4;
}

/**
 * Fixed 5x7 (35-cell) Monday-first current-month calendar heatmap.
 * Remains structurally identical regardless of whether Records is viewing 近 7 天 or 本月.
 */
export function computeFixedMonthHeatmap(
  records: HistoryRecord[],
  dailyGoalMin: number = 20,
  now: Date = new Date()
): HeatmapCell[] {
  const minsByDate = new Map<string, number>();
  for (const r of records) {
    if (!isValidWorkoutRecord(r)) continue;
    minsByDate.set(r.dateKey, (minsByDate.get(r.dateKey) || 0) + r.durationSec / 60);
  }

  const year = now.getFullYear();
  const month = now.getMonth();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const todayKey = formatLocalDateKey(now);

  // Monday = 0 .. Sunday = 6
  const firstDowMon = (new Date(year, month, 1).getDay() + 6) % 7;
  let startOffset = -firstDowMon;
  // If month spans 6 calendar rows and today is past the first week, shift by 1 week so today is always visible
  if (firstDowMon + daysInMonth > 35 && now.getDate() > 7) {
    startOffset += 7;
  }

  const cells: HeatmapCell[] = [];
  for (let i = 0; i < 35; i++) {
    const d = new Date(year, month, 1 + startOffset + i);
    const inMonth = d.getFullYear() === year && d.getMonth() === month;
    const key = formatLocalDateKey(d);
    const minutes = inMonth ? Math.round(minsByDate.get(key) || 0) : 0;
    cells.push({
      dateKey: key,
      dayNum: d.getDate(),
      minutes,
      level: inMonth ? heatLevel(minutes, dailyGoalMin) : 0,
      inMonth,
      isToday: key === todayKey
    });
  }
  return cells;
}

export interface PeriodSeriesPoint {
  dateKey: string;
  label: string;
  fullLabel: string;
  minutes: number;
  reps: number;
  isCurrent: boolean;
  metGoal: boolean;
}

export interface PeriodKpi {
  label: string;
  value: string;
}

export interface PeriodAnalytics {
  kpis: [PeriodKpi, PeriodKpi, PeriodKpi, PeriodKpi];
  chartTitle: string;
  partSubtitle: string;
  dailyGoalMin: number;
  averageMinutes: number;
  streakDays: number;
  series: PeriodSeriesPoint[];
  heatmapCells: HeatmapCell[];
  partBreakdown: BodyPartStat[];
}

const WEEKDAY_NAMES = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

export function computePeriodAnalytics(
  records: HistoryRecord[],
  range: 'week' | 'month',
  dailyGoalMin: number = 20,
  now: Date = new Date()
): PeriodAnalytics {
  const goal = Math.max(5, dailyGoalMin);
  const minsByDate = new Map<string, number>();
  const repsByDate = new Map<string, number>();

  for (const r of records) {
    if (!isValidWorkoutRecord(r)) continue;
    minsByDate.set(r.dateKey, (minsByDate.get(r.dateKey) || 0) + r.durationSec / 60);
    repsByDate.set(r.dateKey, (repsByDate.get(r.dateKey) || 0) + r.completedReps);
  }

  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const todayKey = formatLocalDateKey(today);
  const streakDays = computeStreakDays(records, now);
  const fixedHeatmap = computeFixedMonthHeatmap(records, goal, now);

  if (range === 'week') {
    const series: PeriodSeriesPoint[] = [];
    const weekDateKeys = new Set<string>();
    let totalMin = 0;
    let totalReps = 0;
    let metDays = 0;

    for (let offset = 6; offset >= 0; offset--) {
      const d = new Date(today);
      d.setDate(today.getDate() - offset);
      const key = formatLocalDateKey(d);
      weekDateKeys.add(key);
      const m = Math.round(minsByDate.get(key) || 0);
      const reps = Math.round(repsByDate.get(key) || 0);
      totalMin += m;
      totalReps += reps;
      if (m >= goal) metDays += 1;
      const lbl = key === todayKey ? '今日' : WEEKDAY_NAMES[d.getDay()];
      series.push({
        dateKey: key,
        label: lbl,
        fullLabel: lbl,
        minutes: m,
        reps,
        isCurrent: key === todayKey,
        metGoal: m >= goal
      });
    }

    const averageMinutes = Math.round(totalMin / 7);
    return {
      kpis: [
        { label: '近 7 天累计时长', value: `${totalMin} 分钟` },
        { label: '达标天数', value: `${metDays} / 7 天` },
        { label: '累计完成动作', value: `${totalReps.toLocaleString('en-US')} 次` },
        { label: '日均活力时长', value: `${averageMinutes} 分钟` }
      ],
      chartTitle: '近 7 天活力趋势',
      partSubtitle: '近 7 天部位占比',
      dailyGoalMin: goal,
      averageMinutes,
      streakDays,
      series,
      heatmapCells: fixedHeatmap,
      partBreakdown: accumulateBodyParts(records, (r) => weekDateKeys.has(r.dateKey))
    };
  }

  // Monthly view (current calendar month, daily bars)
  const year = today.getFullYear();
  const month = today.getMonth();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const monthDateKeys = new Set<string>();
  const series: PeriodSeriesPoint[] = [];
  let monthMin = 0;
  let monthReps = 0;
  let metDays = 0;

  for (let day = 1; day <= daysInMonth; day++) {
    const d = new Date(year, month, day);
    const key = formatLocalDateKey(d);
    monthDateKeys.add(key);
    const m = Math.round(minsByDate.get(key) || 0);
    const reps = Math.round(repsByDate.get(key) || 0);
    monthMin += m;
    monthReps += reps;
    if (m >= goal) metDays += 1;
    series.push({
      dateKey: key,
      label: day === 1 || day % 5 === 0 ? `${day}日` : '',
      fullLabel: `本月 ${day} 日`,
      minutes: m,
      reps,
      isCurrent: key === todayKey,
      metGoal: m >= goal
    });
  }

  const elapsedDays = Math.min(daysInMonth, Math.max(1, today.getDate()));
  const averageMinutes = Math.round(monthMin / elapsedDays);

  return {
    kpis: [
      { label: '本月累计时长', value: `${monthMin.toLocaleString('en-US')} 分钟` },
      { label: '本月达标天数', value: `${metDays} / ${daysInMonth} 天` },
      { label: '本月完成动作', value: `${monthReps.toLocaleString('en-US')} 次` },
      { label: '本月日均时长', value: `${averageMinutes} 分钟` }
    ],
    chartTitle: '本月活力趋势',
    partSubtitle: '本月部位占比',
    dailyGoalMin: goal,
    averageMinutes,
    streakDays,
    series,
    heatmapCells: fixedHeatmap,
    partBreakdown: accumulateBodyParts(records, (r) => monthDateKeys.has(r.dateKey))
  };
}
