import React, { useEffect, useRef, useState } from 'react';
import { SlidingSegment } from '../components/SlidingSegment';
import { resolveExercises } from '../data/exerciseCatalog';
import type { AppearanceConfig, SettingsConfig } from '../types/models';
import { AppearanceTab } from './settings/AppearanceTab';
import { CameraTab } from './settings/CameraTab';
import { LibraryTab } from './settings/LibraryTab';
import { RhythmTab } from './settings/RhythmTab';
import { ScheduleTab } from './settings/ScheduleTab';
import {
  makeLibraryDraft,
  makeRhythmDraft,
  makeScheduleDraft,
  parseIntField,
  parseTimeField,
  type LibraryDraft,
  type RhythmDraft,
  type ScheduleDraft
} from './settings/SettingsControls';
import { SystemTab } from './settings/SystemTab';

type SettingsTabId = 'rhythm' | 'schedule' | 'library' | 'appearance' | 'camera' | 'system';

const SETTINGS_TABS: Array<{ value: SettingsTabId; label: string }> = [
  { value: 'rhythm', label: '提醒节奏' },
  { value: 'schedule', label: '监控时间' },
  { value: 'library', label: '动作管理' },
  { value: 'appearance', label: '外观背景' },
  { value: 'camera', label: '镜头声音' },
  { value: 'system', label: '通用设置' }
];

interface SettingsViewProps {
  settings: SettingsConfig;
  appearance: AppearanceConfig;
  effectiveTheme: 'light' | 'dark';
  systemAccentHex: string | null;
  onUpdateSettings: (patch: Partial<SettingsConfig>) => void;
  onSaveAppearance: (cfg: AppearanceConfig) => void;
  onResetAppearance: () => void;
  onOpenAppearanceFile: () => void;
  onOpenDataFolder: () => void;
  onClearHistory: () => void;
  onOpenOnboarding: () => void;
  onTestFullOverlay: () => void;
  onTestNativeNotification: () => Promise<void>;
  onOpenSystemNotificationSettings: () => void;
  onToast: (msg: string) => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  settings,
  appearance,
  effectiveTheme,
  systemAccentHex,
  onUpdateSettings,
  onSaveAppearance,
  onResetAppearance,
  onOpenAppearanceFile,
  onOpenDataFolder,
  onClearHistory,
  onOpenOnboarding,
  onTestFullOverlay,
  onTestNativeNotification,
  onOpenSystemNotificationSettings,
  onToast
}) => {
  const [tab, setTab] = useState<SettingsTabId>('rhythm');
  const [tabDir, setTabDir] = useState<1 | -1>(1);
  const [editing, setEditing] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [rhythmDraft, setRhythmDraft] = useState<RhythmDraft>(() => makeRhythmDraft(settings));
  const [scheduleDraft, setScheduleDraft] = useState<ScheduleDraft>(() => makeScheduleDraft(settings));
  const [libraryDraft, setLibraryDraft] = useState<LibraryDraft>(() => makeLibraryDraft(settings));
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!editing) {
      setRhythmDraft(makeRhythmDraft(settings));
      setScheduleDraft(makeScheduleDraft(settings));
      setLibraryDraft(makeLibraryDraft(settings));
    }
  }, [settings, editing]);

  const isEditableTab = tab === 'rhythm' || tab === 'schedule' || tab === 'library';

  const resetCurrentDraft = () => {
    setRhythmDraft(makeRhythmDraft(settings));
    setScheduleDraft(makeScheduleDraft(settings));
    setLibraryDraft(makeLibraryDraft(settings));
    setFormError(null);
    setEditing(false);
  };

  const switchTab = (nextTab: SettingsTabId) => {
    if (nextTab === tab) return;
    const prevIdx = SETTINGS_TABS.findIndex((t) => t.value === tab);
    const nextIdx = SETTINGS_TABS.findIndex((t) => t.value === nextTab);
    setTabDir(nextIdx >= prevIdx ? 1 : -1);
    if (editing) resetCurrentDraft();
    setTab(nextTab);
    if (scrollRef.current) scrollRef.current.scrollTop = 0;
  };

  const handleBeginEdit = () => {
    setRhythmDraft(makeRhythmDraft(settings));
    setScheduleDraft(makeScheduleDraft(settings));
    setLibraryDraft(makeLibraryDraft(settings));
    setFormError(null);
    setEditing(true);
  };

  const handleSaveCurrent = () => {
    if (tab === 'rhythm') {
      const microInterval = parseIntField(rhythmDraft.microInterval, 1, 180, '轻放松间隔');
      if (!microInterval.ok) return setFormError(microInterval.error);
      const microDuration = parseIntField(rhythmDraft.microDuration, 1, 30, '轻放松时长');
      if (!microDuration.ok) return setFormError(microDuration.error);
      const macroInterval = parseIntField(rhythmDraft.macroInterval, 2, 240, '大锻炼间隔');
      if (!macroInterval.ok) return setFormError(macroInterval.error);
      const macroDuration = parseIntField(rhythmDraft.macroDuration, 1, 45, '大锻炼时长');
      if (!macroDuration.ok) return setFormError(macroDuration.error);
      if (macroInterval.value < microInterval.value) return setFormError('大锻炼间隔不能短于轻放松间隔');
      const defaultSnooze = parseIntField(rhythmDraft.defaultSnooze, 1, 60, '默认推迟时长');
      if (!defaultSnooze.ok) return setFormError(defaultSnooze.error);
      const nudgeAfterSnoozes = parseIntField(rhythmDraft.nudgeAfterSnoozes, 0, 10, '连续推迟提示次数');
      if (!nudgeAfterSnoozes.ok) return setFormError(nudgeAfterSnoozes.error);
      const restBetweenSec = parseIntField(rhythmDraft.restBetweenSec, 3, 60, '动作间休息时长');
      if (!restBetweenSec.ok) return setFormError(restBetweenSec.error);
      const dailyGoalMin = parseIntField(rhythmDraft.dailyGoalMin, 5, 180, '每日目标时长');
      if (!dailyGoalMin.ok) return setFormError(dailyGoalMin.error);

      setFormError(null);
      onUpdateSettings({
        microInterval: microInterval.value,
        microDuration: microDuration.value,
        macroInterval: macroInterval.value,
        macroDuration: macroDuration.value,
        defaultSnooze: defaultSnooze.value,
        nudgeAfterSnoozes: nudgeAfterSnoozes.value,
        restBetweenSec: restBetweenSec.value,
        dailyGoalMin: dailyGoalMin.value
      });
      setEditing(false);
      onToast('已保存提醒节奏设置');
      return;
    }

    if (tab === 'schedule') {
      const startT = parseTimeField(scheduleDraft.startMonitorTime, '开始监控时间');
      if (!startT.ok) return setFormError(startT.error);
      const endT = parseTimeField(scheduleDraft.endMonitorTime, '结束监控时间');
      if (!endT.ok) return setFormError(endT.error);
      if (endT.minutes <= startT.minutes) return setFormError('结束监控时间必须晚于开始监控时间');
      const startupDelay = parseIntField(scheduleDraft.startupDelayMin, 0, 120, '启动延迟缓冲');
      if (!startupDelay.ok) return setFormError(startupDelay.error);
      const idleReset = parseIntField(scheduleDraft.idleResetMin, 1, 60, '离开重置时长');
      if (!idleReset.ok) return setFormError(idleReset.error);

      let lunchStartVal = settings.lunchStart;
      let lunchEndVal = settings.lunchEnd;
      if (scheduleDraft.lunchDndEnabled) {
        const ls = parseTimeField(scheduleDraft.lunchStart, '午休开始时间');
        if (!ls.ok) return setFormError(ls.error);
        const le = parseTimeField(scheduleDraft.lunchEnd, '午休结束时间');
        if (!le.ok) return setFormError(le.error);
        if (le.minutes <= ls.minutes) return setFormError('午休结束时间必须晚于午休开始时间');
        lunchStartVal = ls.value;
        lunchEndVal = le.value;
      }

      const postBuf = parseIntField(scheduleDraft.postMeetingBufferMin, 1, 30, '避让后缓冲时长');
      if (!postBuf.ok) return setFormError(postBuf.error);

      setFormError(null);
      onUpdateSettings({
        startMonitorTime: startT.value,
        endMonitorTime: endT.value,
        startupDelayMin: startupDelay.value,
        activeTrackingOnly: scheduleDraft.activeTrackingOnly,
        idleResetMin: idleReset.value,
        lunchDndEnabled: scheduleDraft.lunchDndEnabled,
        lunchStart: lunchStartVal,
        lunchEnd: lunchEndVal,
        nativeNotificationsEnabled: scheduleDraft.nativeNotificationsEnabled,
        reminderDelivery: scheduleDraft.reminderDelivery,
        smartDndNativeToast: scheduleDraft.smartDndNativeToast,
        postMeetingBufferMin: postBuf.value
      });
      setEditing(false);
      onToast('已保存监控时间设置');
      return;
    }

    if (tab === 'library') {
      const resolved = resolveExercises(settings);
      const nextOverrides: SettingsConfig['exerciseOverrides'] = {};
      for (const ex of resolved) {
        const draftItem = libraryDraft.items[ex.id] || { enabled: ex.enabled, target: String(ex.target) };
        const minVal = ex.mode === 'hold' ? 5 : 2;
        const maxVal = ex.mode === 'hold' ? 300 : 200;
        const parsed = parseIntField(draftItem.target, minVal, maxVal, `${ex.name}单组数量`);
        if (!parsed.ok) return setFormError(parsed.error);
        nextOverrides[ex.id] = { enabled: draftItem.enabled, target: parsed.value };
      }
      setFormError(null);
      onUpdateSettings({
        silentJumpMode: libraryDraft.silentJumpMode,
        exerciseOverrides: nextOverrides
      });
      setEditing(false);
      onToast('已保存并锁定动作管理设置');
    }
  };

  const paneAnimClass = tabDir >= 0 ? 'anim-pane-right' : 'anim-pane-left';

  return (
    <section className="page-stage" aria-label="设置">
      <div className="stage-upper set-upper anim-upper">
        <h2>设置</h2>
        <div className="set-tabs-bar">
          <SlidingSegment
            value={tab}
            options={SETTINGS_TABS}
            className="set-tabs"
            outerG2=""
            pillG2="12"
            role="tablist"
            ariaLabel="设置分类"
            onChange={switchTab}
          />

          <div className="set-edit-actions" style={{ visibility: isEditableTab ? 'visible' : 'hidden' }}>
            {!editing ? (
              <button type="button" className="s-btn" data-g2="11" onClick={handleBeginEdit}>
                编辑参数
              </button>
            ) : (
              <>
                <button type="button" className="s-btn" data-g2="11" onClick={resetCurrentDraft}>
                  取消
                </button>
                <button type="button" className="s-btn primary" data-g2="11" onClick={handleSaveCurrent}>
                  保存并锁定
                </button>
              </>
            )}
          </div>
        </div>
      </div>

      <div className="stage-lower-wrap anim-sheet">
        <div className="stage-lower set-lower" data-g2="32,32,0,0" data-g2-top-edge="var(--sheet-top-edge)">
          <div className="set-lower-scroll" ref={scrollRef}>
            {tab === 'rhythm' && (
              <RhythmTab
                draft={rhythmDraft}
                editing={editing}
                error={formError}
                animClass={paneAnimClass}
                onDraftChange={setRhythmDraft}
              />
            )}
            {tab === 'schedule' && (
              <ScheduleTab
                draft={scheduleDraft}
                editing={editing}
                error={formError}
                animClass={paneAnimClass}
                onDraftChange={setScheduleDraft}
                onTestNativeNotification={onTestNativeNotification}
                onOpenSystemNotificationSettings={onOpenSystemNotificationSettings}
              />
            )}
            {tab === 'library' && (
              <LibraryTab
                settings={settings}
                draft={libraryDraft}
                editing={editing}
                error={formError}
                animClass={paneAnimClass}
                onDraftChange={setLibraryDraft}
              />
            )}
            {tab === 'appearance' && (
              <AppearanceTab
                appearance={appearance}
                effectiveTheme={effectiveTheme}
                systemAccentHex={systemAccentHex}
                animClass={paneAnimClass}
                onSaveAppearance={onSaveAppearance}
                onResetAppearance={onResetAppearance}
                onOpenAppearanceFile={onOpenAppearanceFile}
              />
            )}
            {tab === 'camera' && (
              <CameraTab
                settings={settings}
                animClass={paneAnimClass}
                onUpdateSettings={onUpdateSettings}
                onTestFullOverlay={onTestFullOverlay}
                onToast={onToast}
              />
            )}
            {tab === 'system' && (
              <SystemTab
                settings={settings}
                animClass={paneAnimClass}
                onUpdateSettings={onUpdateSettings}
                onOpenOnboarding={onOpenOnboarding}
                onOpenDataFolder={onOpenDataFolder}
                onClearHistory={onClearHistory}
                onToast={onToast}
              />
            )}
          </div>
        </div>
      </div>
    </section>
  );
};
