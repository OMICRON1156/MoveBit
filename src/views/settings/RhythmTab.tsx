import React from 'react';
import { G2NumberBox, SettingRow, pickFirstError, type FieldErrorMap, type RhythmDraft } from './SettingsControls';

interface RhythmTabProps {
  draft: RhythmDraft;
  editing: boolean;
  error: string | null;
  fieldErrors: FieldErrorMap;
  shaking: boolean;
  animClass: string;
  onDraftChange: React.Dispatch<React.SetStateAction<RhythmDraft>>;
  onFieldBlur: (fieldKey: string) => void;
}

export const RhythmTab: React.FC<RhythmTabProps> = ({
  draft,
  editing,
  error,
  fieldErrors,
  shaking,
  animClass,
  onDraftChange,
  onFieldBlur
}) => (
  <div key="pane-rhythm" className={`set-pane ${animClass}`}>
    {error && (
      <div className="form-error-banner" data-g2="11" role="alert">
        {error}
      </div>
    )}

    <SettingRow
      title="轻放松节奏"
      desc={draft.microEnabled ? '坐姿舒缓间隔与单次时长' : '已关闭轻放松定时提醒，仍可在今日看板随时手动开启'}
      errorText={pickFirstError(fieldErrors, ['microInterval', 'microDuration'])}
      wrap
    >
      <G2NumberBox
        prefix="每"
        suffix="分钟"
        ariaLabel="轻放松间隔分钟"
        fieldKey="microInterval"
        value={draft.microInterval}
        frozen={!editing}
        disabled={!draft.microEnabled}
        invalid={Boolean(fieldErrors.microInterval)}
        shaking={shaking}
        onChange={(v) => onDraftChange((d) => ({ ...d, microInterval: v }))}
        onBlur={() => onFieldBlur('microInterval')}
      />
      <G2NumberBox
        prefix="放松"
        suffix="分钟"
        ariaLabel="轻放松时长分钟"
        fieldKey="microDuration"
        value={draft.microDuration}
        frozen={!editing}
        disabled={!draft.microEnabled}
        invalid={Boolean(fieldErrors.microDuration)}
        shaking={shaking}
        onChange={(v) => onDraftChange((d) => ({ ...d, microDuration: v }))}
        onBlur={() => onFieldBlur('microDuration')}
      />
      <button
        type="button"
        disabled={!editing}
        className={`f-toggle ${draft.microEnabled ? 'on' : ''}`}
        aria-label="轻放松定时提醒开关"
        onClick={() => onDraftChange((d) => ({ ...d, microEnabled: !d.microEnabled }))}
      />
    </SettingRow>

    <SettingRow
      title="大锻炼节奏"
      desc={
        draft.macroEnabled
          ? '与轻放松重合时自动升级为站立大锻炼'
          : '已关闭大锻炼定时提醒，仍可在今日看板随时手动开启'
      }
      errorText={pickFirstError(fieldErrors, ['macroInterval', 'macroDuration'])}
      wrap
    >
      <G2NumberBox
        prefix="每"
        suffix="分钟"
        ariaLabel="大锻炼间隔分钟"
        fieldKey="macroInterval"
        value={draft.macroInterval}
        frozen={!editing}
        disabled={!draft.macroEnabled}
        invalid={Boolean(fieldErrors.macroInterval)}
        shaking={shaking}
        onChange={(v) => onDraftChange((d) => ({ ...d, macroInterval: v }))}
        onBlur={() => onFieldBlur('macroInterval')}
      />
      <G2NumberBox
        prefix="锻炼"
        suffix="分钟"
        ariaLabel="大锻炼时长分钟"
        fieldKey="macroDuration"
        value={draft.macroDuration}
        frozen={!editing}
        disabled={!draft.macroEnabled}
        invalid={Boolean(fieldErrors.macroDuration)}
        shaking={shaking}
        onChange={(v) => onDraftChange((d) => ({ ...d, macroDuration: v }))}
        onBlur={() => onFieldBlur('macroDuration')}
      />
      <button
        type="button"
        disabled={!editing}
        className={`f-toggle ${draft.macroEnabled ? 'on' : ''}`}
        aria-label="大锻炼定时提醒开关"
        onClick={() => onDraftChange((d) => ({ ...d, macroEnabled: !d.macroEnabled }))}
      />
    </SettingRow>

    <SettingRow
      title="默认推迟与温和提醒"
      desc="稍后提醒时长与连续推迟提示（提示次数填 0 关闭）"
      errorText={pickFirstError(fieldErrors, ['defaultSnooze', 'nudgeAfterSnoozes'])}
    >
      <G2NumberBox
        prefix="推迟"
        suffix="分钟"
        ariaLabel="默认推迟分钟"
        fieldKey="defaultSnooze"
        value={draft.defaultSnooze}
        frozen={!editing}
        invalid={Boolean(fieldErrors.defaultSnooze)}
        shaking={shaking}
        onChange={(v) => onDraftChange((d) => ({ ...d, defaultSnooze: v }))}
        onBlur={() => onFieldBlur('defaultSnooze')}
      />
      <G2NumberBox
        prefix="连续"
        suffix="次提示"
        ariaLabel="连续推迟提示次数"
        fieldKey="nudgeAfterSnoozes"
        value={draft.nudgeAfterSnoozes}
        frozen={!editing}
        invalid={Boolean(fieldErrors.nudgeAfterSnoozes)}
        shaking={shaking}
        width={34}
        onChange={(v) => onDraftChange((d) => ({ ...d, nudgeAfterSnoozes: v }))}
        onBlur={() => onFieldBlur('nudgeAfterSnoozes')}
      />
    </SettingRow>

    <SettingRow
      title="动作间休息与每日目标"
      desc="组间喘息秒数（填 0 直接进入下一组）及今日看板活动目标时长"
      errorText={pickFirstError(fieldErrors, ['restBetweenSec', 'dailyGoalMin'])}
    >
      <G2NumberBox
        prefix="休息"
        suffix="秒"
        ariaLabel="动作间休息秒数"
        fieldKey="restBetweenSec"
        value={draft.restBetweenSec}
        frozen={!editing}
        invalid={Boolean(fieldErrors.restBetweenSec)}
        shaking={shaking}
        onChange={(v) => onDraftChange((d) => ({ ...d, restBetweenSec: v }))}
        onBlur={() => onFieldBlur('restBetweenSec')}
      />
      <G2NumberBox
        prefix="目标"
        suffix="分钟"
        ariaLabel="每日目标分钟"
        fieldKey="dailyGoalMin"
        value={draft.dailyGoalMin}
        frozen={!editing}
        invalid={Boolean(fieldErrors.dailyGoalMin)}
        shaking={shaking}
        onChange={(v) => onDraftChange((d) => ({ ...d, dailyGoalMin: v }))}
        onBlur={() => onFieldBlur('dailyGoalMin')}
      />
    </SettingRow>
  </div>
);
