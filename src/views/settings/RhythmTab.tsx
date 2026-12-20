import React from 'react';
import { G2NumberBox, SettingRow, type RhythmDraft } from './SettingsControls';

interface RhythmTabProps {
  draft: RhythmDraft;
  editing: boolean;
  error: string | null;
  animClass: string;
  onDraftChange: React.Dispatch<React.SetStateAction<RhythmDraft>>;
}

export const RhythmTab: React.FC<RhythmTabProps> = ({ draft, editing, error, animClass, onDraftChange }) => (
  <div key="pane-rhythm" className={`set-pane ${animClass}`}>
    {error && (
      <div className="form-error-banner" data-g2="11">
        {error}
      </div>
    )}

    <SettingRow title="轻放松节奏" desc="坐姿舒缓间隔与单次时长">
      <G2NumberBox
        prefix="每"
        suffix="分钟"
        ariaLabel="轻放松间隔分钟"
        value={draft.microInterval}
        frozen={!editing}
        onChange={(v) => onDraftChange((d) => ({ ...d, microInterval: v }))}
      />
      <G2NumberBox
        prefix="放松"
        suffix="分钟"
        ariaLabel="轻放松时长分钟"
        value={draft.microDuration}
        frozen={!editing}
        onChange={(v) => onDraftChange((d) => ({ ...d, microDuration: v }))}
      />
    </SettingRow>

    <SettingRow title="大锻炼节奏" desc="与轻放松重合时自动升级为站立大锻炼">
      <G2NumberBox
        prefix="每"
        suffix="分钟"
        ariaLabel="大锻炼间隔分钟"
        value={draft.macroInterval}
        frozen={!editing}
        onChange={(v) => onDraftChange((d) => ({ ...d, macroInterval: v }))}
      />
      <G2NumberBox
        prefix="锻炼"
        suffix="分钟"
        ariaLabel="大锻炼时长分钟"
        value={draft.macroDuration}
        frozen={!editing}
        onChange={(v) => onDraftChange((d) => ({ ...d, macroDuration: v }))}
      />
    </SettingRow>

    <SettingRow title="默认推迟与温和提醒" desc="稍后提醒时长与连续推迟提示（填 0 关闭提示）">
      <G2NumberBox
        prefix="推迟"
        suffix="分钟"
        ariaLabel="默认推迟分钟"
        value={draft.defaultSnooze}
        frozen={!editing}
        onChange={(v) => onDraftChange((d) => ({ ...d, defaultSnooze: v }))}
      />
      <G2NumberBox
        prefix="连续"
        suffix="次提示"
        ariaLabel="连续推迟提示次数"
        value={draft.nudgeAfterSnoozes}
        frozen={!editing}
        width={32}
        onChange={(v) => onDraftChange((d) => ({ ...d, nudgeAfterSnoozes: v }))}
      />
    </SettingRow>

    <SettingRow title="动作间休息与每日目标" desc="组间喘息秒数及今日看板每日活动目标时长">
      <G2NumberBox
        prefix="休息"
        suffix="秒"
        ariaLabel="动作间休息秒数"
        value={draft.restBetweenSec}
        frozen={!editing}
        onChange={(v) => onDraftChange((d) => ({ ...d, restBetweenSec: v }))}
      />
      <G2NumberBox
        prefix="目标"
        suffix="分钟"
        ariaLabel="每日目标分钟"
        value={draft.dailyGoalMin}
        frozen={!editing}
        onChange={(v) => onDraftChange((d) => ({ ...d, dailyGoalMin: v }))}
      />
    </SettingRow>
  </div>
);
