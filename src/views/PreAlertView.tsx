import React, { useEffect, useState } from 'react';
import { IconLogo } from '../components/Icons';
import { audioCoach } from '../engine/audioCoach';
import { planSessionExercises } from '../engine/sessionPlanner';
import type { ExerciseTier, HistoryRecord, SettingsConfig } from '../types/models';

interface PreAlertViewProps {
  settings: SettingsConfig;
  history: HistoryRecord[];
}

export const PreAlertView: React.FC<PreAlertViewProps> = ({ settings, history }) => {
  const [tier, setTier] = useState<ExerciseTier>('micro');
  const [secLeft, setSecLeft] = useState(10);

  useEffect(() => {
    window.movebit?.getPreAlertPayload().then((p) => {
      if (p?.tier) setTier(p.tier);
    });
    audioCoach.setProfile(settings.soundProfile);
    audioCoach.playPreAlert(settings.soundEnabled, settings.soundProfile);
  }, [settings.soundEnabled, settings.soundProfile]);

  useEffect(() => {
    const id = window.setInterval(() => {
      setSecLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(id);
          void window.movebit?.preAlertStartNow();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  const previewNames = planSessionExercises(tier, settings, history)
    .slice(0, 3)
    .map((e) => e.name)
    .join(' / ');
  const mins = tier === 'macro' ? settings.macroDuration : settings.microDuration;

  return (
    <div className="prealert-window-card" data-g2="16" data-g2-stroke="var(--stroke-strong)">
      <div>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}>
            <IconLogo size={18} />
            <span className={`chip ${tier === 'macro' ? 'chip-warm' : 'chip-accent'}`} data-g2="10">
              {tier === 'macro' ? '站立锻炼提醒' : '轻放松提醒'}
            </span>
          </span>
          <strong
            key={secLeft}
            className="countdown-pop"
            style={{ fontSize: 17, fontVariantNumeric: 'tabular-nums', color: 'var(--accent)' }}
          >
            {secLeft}s
          </strong>
        </div>
        <div style={{ fontSize: 14, fontWeight: 600, marginBottom: 4 }}>
          该起来{tier === 'macro' ? '站立锻炼' : '轻放松'} {mins} 分钟了
        </div>
        <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginBottom: 10 }}>{previewNames}</div>
        <div className="progress-track" style={{ height: 5 }}>
          <div className="progress-fill" style={{ width: `${secLeft * 10}%` }} />
        </div>
      </div>

      <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 12 }}>
        <button
          type="button"
          className="f-btn f-btn-sm"
          data-g2="10"
          data-g2-stroke="var(--stroke-control)"
          onClick={() => void window.movebit?.preAlertSnooze(settings.defaultSnooze)}
        >
          稍后 {settings.defaultSnooze} 分钟
        </button>
        <button
          type="button"
          className="f-btn f-btn-sm f-btn-primary"
          data-g2="10"
          onClick={() => void window.movebit?.preAlertStartNow()}
        >
          立刻开始
        </button>
      </div>
    </div>
  );
};
