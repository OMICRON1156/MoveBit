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
  validateLibraryDraft,
  validateRhythmDraft,
  validateScheduleDraft,
  type FieldErrorMap,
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
  const [fieldErrors, setFieldErrors] = useState<FieldErrorMap>({});
  const [shaking, setShaking] = useState(false);
  const [revealFilterAllSeq, setRevealFilterAllSeq] = useState(0);
  const shakeTimerRef = useRef<number>(0);

  const triggerShake = () => {
    setShaking(false);
    window.clearTimeout(shakeTimerRef.current);
    window.requestAnimationFrame(() => {
      setShaking(true);
      shakeTimerRef.current = window.setTimeout(() => setShaking(false), 320);
    });
  };

  useEffect(() => () => window.clearTimeout(shakeTimerRef.current), []);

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

  // Live re-validation once errors are visible so fixing an invalid input clears its highlight immediately
  const hasVisibleErrors = Object.keys(fieldErrors).length > 0 || formError !== null;

  useEffect(() => {
    if (!editing || !hasVisibleErrors) return;
    if (tab === 'rhythm') {
      const res = validateRhythmDraft(rhythmDraft, settings);
      if (res.ok) {
        setFieldErrors({});
        setFormError(null);
      } else {
        setFieldErrors(res.errors);
        setFormError(res.summary);
      }
    } else if (tab === 'schedule') {
      const res = validateScheduleDraft(scheduleDraft, settings);
      if (res.ok) {
        setFieldErrors({});
        setFormError(null);
      } else {
        setFieldErrors(res.errors);
        setFormError(res.summary);
      }
    } else if (tab === 'library') {
      const res = validateLibraryDraft(libraryDraft, resolveExercises(settings));
      if (res.ok) {
        setFieldErrors({});
        setFormError(null);
      } else {
        setFieldErrors(res.errors);
        setFormError(res.summary);
      }
    }
  }, [editing, hasVisibleErrors, tab, rhythmDraft, scheduleDraft, libraryDraft, settings]);

  const isEditableTab = tab === 'rhythm' || tab === 'schedule' || tab === 'library';

  const resetCurrentDraft = () => {
    setRhythmDraft(makeRhythmDraft(settings));
    setScheduleDraft(makeScheduleDraft(settings));
    setLibraryDraft(makeLibraryDraft(settings));
    setFormError(null);
    setFieldErrors({});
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
    setFieldErrors({});
    setEditing(true);
  };

  const focusFirstInvalidField = (fieldKey: string) => {
    window.requestAnimationFrame(() => {
      const container = scrollRef.current;
      if (!container) return;
      const escaped = typeof CSS !== 'undefined' && typeof CSS.escape === 'function' ? CSS.escape(fieldKey) : fieldKey;
      const target = container.querySelector<HTMLElement>(`[data-field-key="${escaped}"]`);
      if (target) {
        target.scrollIntoView({ behavior: 'smooth', block: 'center' });
        const inp = target.querySelector<HTMLInputElement>('input');
        inp?.focus();
      } else {
        container.scrollTo({ top: 0, behavior: 'smooth' });
      }
    });
  };

  const handleSaveCurrent = () => {
    if (tab === 'rhythm') {
      const res = validateRhythmDraft(rhythmDraft, settings);
      if (!res.ok) {
        setFieldErrors(res.errors);
        setFormError(res.summary);
        triggerShake();
        onToast('存在未通过校验的数值，请按提示修改后再保存');
        focusFirstInvalidField(res.firstErrorKey);
        return;
      }
      setFieldErrors({});
      setFormError(null);
      onUpdateSettings(res.patch);
      setEditing(false);
      onToast('已保存提醒节奏设置');
      return;
    }

    if (tab === 'schedule') {
      const res = validateScheduleDraft(scheduleDraft, settings);
      if (!res.ok) {
        setFieldErrors(res.errors);
        setFormError(res.summary);
        triggerShake();
        onToast('存在不合法的时间或数值，请按提示修改后再保存');
        focusFirstInvalidField(res.firstErrorKey);
        return;
      }
      setFieldErrors({});
      setFormError(null);
      onUpdateSettings(res.patch);
      setEditing(false);
      onToast('已保存监控时间设置');
      return;
    }

    if (tab === 'library') {
      const res = validateLibraryDraft(libraryDraft, resolveExercises(settings));
      if (!res.ok) {
        setFieldErrors(res.errors);
        setFormError(res.summary);
        triggerShake();
        setRevealFilterAllSeq((n) => n + 1);
        onToast('动作数量需在 1 至 200 之间，请按提示修改后再保存');
        window.setTimeout(() => focusFirstInvalidField(res.firstErrorKey), 40);
        return;
      }
      setFieldErrors({});
      setFormError(null);
      onUpdateSettings(res.patch);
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
                fieldErrors={fieldErrors}
                shaking={shaking}
                animClass={paneAnimClass}
                onDraftChange={setRhythmDraft}
              />
            )}
            {tab === 'schedule' && (
              <ScheduleTab
                draft={scheduleDraft}
                editing={editing}
                error={formError}
                fieldErrors={fieldErrors}
                shaking={shaking}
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
                fieldErrors={fieldErrors}
                shaking={shaking}
                revealFilterAllSeq={revealFilterAllSeq}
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
