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
  { value: 'schedule', label: '提醒时间' },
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
  appVersion: string;
  repoUrl: string;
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
  appVersion,
  repoUrl,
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
  const [touchedFields, setTouchedFields] = useState<string[]>([]);
  const [submitAttempted, setSubmitAttempted] = useState(false);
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

  // Live validation: show positive inline hint immediately when a non-empty numeric value is out of bounds or non-integer,
  // while keeping blank fields quiet until blur or clicking Save.
  useEffect(() => {
    if (!editing) return;
    const validate = () => {
      if (tab === 'rhythm') return validateRhythmDraft(rhythmDraft, settings);
      if (tab === 'schedule') return validateScheduleDraft(scheduleDraft, settings);
      if (tab === 'library') return validateLibraryDraft(libraryDraft, resolveExercises(settings));
      return null;
    };
    const res = validate();
    if (!res) return;
    if (res.ok) {
      setFieldErrors({});
      setFormError(null);
      return;
    }
    if (submitAttempted) {
      setFieldErrors(res.errors);
      setFormError(res.summary);
      return;
    }
    const isNonEmptyNumericField = (key: string): boolean => {
      if (tab === 'rhythm') {
        const val = (rhythmDraft as unknown as Record<string, unknown>)[key];
        return typeof val === 'string' && val.trim().length > 0;
      }
      if (tab === 'schedule') {
        if (key === 'startMonitorTime' || key === 'endMonitorTime' || key === 'lunchStart' || key === 'lunchEnd') {
          return false;
        }
        const val = (scheduleDraft as unknown as Record<string, unknown>)[key];
        return typeof val === 'string' && val.trim().length > 0;
      }
      if (tab === 'library') {
        const item = libraryDraft.items[key];
        return Boolean(item && item.target.trim().length > 0);
      }
      return false;
    };
    const touchedSet = new Set(touchedFields);
    const visible: FieldErrorMap = {};
    for (const [k, msg] of Object.entries(res.errors)) {
      if (touchedSet.has(k) || isNonEmptyNumericField(k)) {
        visible[k] = msg;
      }
    }
    setFieldErrors(visible);
    setFormError(null);
  }, [editing, submitAttempted, touchedFields, tab, rhythmDraft, scheduleDraft, libraryDraft, settings]);

  const handleFieldBlur = (fieldKey: string) => {
    if (!editing) return;
    const relatedKeys = [fieldKey];
    if (fieldKey === 'startMonitorTime' || fieldKey === 'endMonitorTime') {
      relatedKeys.push('startMonitorTime', 'endMonitorTime');
    } else if (fieldKey === 'lunchStart' || fieldKey === 'lunchEnd') {
      relatedKeys.push('lunchStart', 'lunchEnd');
    } else if (fieldKey === 'microInterval') {
      relatedKeys.push('macroInterval');
    }
    setTouchedFields((prev) => {
      const next = new Set(prev);
      let changed = false;
      for (const k of relatedKeys) {
        if (!next.has(k)) {
          next.add(k);
          changed = true;
        }
      }
      return changed ? Array.from(next) : prev;
    });
  };

  const isEditableTab = tab === 'rhythm' || tab === 'schedule' || tab === 'library';

  const resetCurrentDraft = () => {
    setRhythmDraft(makeRhythmDraft(settings));
    setScheduleDraft(makeScheduleDraft(settings));
    setLibraryDraft(makeLibraryDraft(settings));
    setFormError(null);
    setFieldErrors({});
    setTouchedFields([]);
    setSubmitAttempted(false);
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
    setTouchedFields([]);
    setSubmitAttempted(false);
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
        setSubmitAttempted(true);
        setFieldErrors(res.errors);
        setFormError(res.summary);
        triggerShake();
        onToast('请按提示填写正确的整数后再保存');
        focusFirstInvalidField(res.firstErrorKey);
        return;
      }
      setSubmitAttempted(false);
      setTouchedFields([]);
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
        setSubmitAttempted(true);
        setFieldErrors(res.errors);
        setFormError(res.summary);
        triggerShake();
        onToast('请按提示核对时间和整数后再保存');
        focusFirstInvalidField(res.firstErrorKey);
        return;
      }
      setSubmitAttempted(false);
      setTouchedFields([]);
      setFieldErrors({});
      setFormError(null);
      onUpdateSettings(res.patch);
      setEditing(false);
      onToast('已保存提醒时间设置');
      return;
    }

    if (tab === 'library') {
      const res = validateLibraryDraft(libraryDraft, resolveExercises(settings));
      if (!res.ok) {
        setSubmitAttempted(true);
        setFieldErrors(res.errors);
        setFormError(res.summary);
        triggerShake();
        setRevealFilterAllSeq((n) => n + 1);
        onToast(
          settings.cameraEnabled === false
            ? '动作倒计时请填写 1 至 200 的整数'
            : '动作单组数量请填写 1 至 200 的整数'
        );
        window.setTimeout(() => focusFirstInvalidField(res.firstErrorKey), 40);
        return;
      }
      setSubmitAttempted(false);
      setTouchedFields([]);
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
                onFieldBlur={handleFieldBlur}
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
                onFieldBlur={handleFieldBlur}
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
                onFieldBlur={handleFieldBlur}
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
                appVersion={appVersion}
                repoUrl={repoUrl}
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
