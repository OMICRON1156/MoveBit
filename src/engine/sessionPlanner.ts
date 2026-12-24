import { resolveExercises, type ResolvedExercise } from '../data/exerciseCatalog';
import { addRecordBodyParts, formatLocalDateKey, isValidWorkoutRecord } from './analytics';
import type { BodyPart, ExerciseTier, HistoryRecord, SettingsConfig } from '../types/models';

export function planSessionExercises(
  tier: ExerciseTier,
  settings: SettingsConfig,
  history: HistoryRecord[],
  customExerciseIds?: string[],
  now: Date = new Date()
): ResolvedExercise[] {
  const all = resolveExercises(settings);

  if (customExerciseIds && customExerciseIds.length > 0) {
    const selected = customExerciseIds
      .map((id) => all.find((e) => e.id === id))
      .filter((e): e is ResolvedExercise => Boolean(e));
    if (selected.length > 0) return selected;
  }

  const enabledPool = all.filter((e) => e.tier === tier && e.enabled);
  const pool = enabledPool.length > 0 ? enabledPool : all.filter((e) => e.tier === tier);

  const todayKey = formatLocalDateKey(now);
  const partCounts: Record<BodyPart, number> = { 颈部: 0, 肩背: 0, 上肢: 0, 手部: 0, 下肢: 0, 有氧: 0 };
  for (const rec of history) {
    if (rec.dateKey !== todayKey || !isValidWorkoutRecord(rec)) continue;
    addRecordBodyParts(partCounts, rec.bodyParts);
  }

  // Prioritize under-worked body parts today with gentle tie-breaking shuffle
  const scored = pool.map((ex) => ({
    ex,
    score: (partCounts[ex.part] || 0) * 10 + Math.random() * 6
  }));
  scored.sort((a, b) => a.score - b.score);

  const targetTotalSec = (tier === 'macro' ? settings.macroDuration : settings.microDuration) * 60;
  const restSec = settings.restBetweenSec;
  const plan: ResolvedExercise[] = [];
  let accSec = 0;

  const isPureCountdown = settings.cameraEnabled === false;
  for (let pass = 0; pass < 3 && accSec < targetTotalSec; pass++) {
    for (const item of scored) {
      if (pass > 0 && plan.length >= 6) break;
      const prev = plan[plan.length - 1];
      if (prev && prev.id === item.ex.id && scored.length > 1) continue;
      plan.push(item.ex);
      const exSec = isPureCountdown
        ? item.ex.countdownSec + (item.ex.splitStages ? item.ex.splitStages.transitionSec : 0)
        : item.ex.estimatedSecPerSet;
      accSec += exSec + (plan.length > 1 ? restSec : 0);
      if (accSec >= targetTotalSec * 0.88) break;
    }
  }

  return plan.length > 0 ? plan : [pool[0]];
}
